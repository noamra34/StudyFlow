import type { QueryResultRow } from 'pg';
import type { components } from '../../../shared/learning-api.types.ts';
import { normalizeSummaryText, sha256 } from '../services/summary-pdf.ts';

type Schemas = components['schemas'];
export type ProcessingResult = Schemas['ProcessingResult'];
export type ProcessingFailure = Schemas['ProcessingFailure'];
export type PublicQuestion = Schemas['Question'];
export type AnswerResult = Schemas['AnswerResult'];

export interface Queryable {
  query<Row extends QueryResultRow = QueryResultRow>(
    sql: string, values?: unknown[]
  ): Promise<{ rows: Row[] }>;
}

export interface LearningClient extends Queryable {
  release(): void;
}

export interface LearningDb extends Queryable {
  connect(): Promise<LearningClient>;
}

export type QuestionDraft = {
  topic: string;
  question: string;
  difficulty: Schemas['Difficulty'];
  options: string[];
  correctOptionIndex: number;
  explanation: string;
  evidence: string;
};

export type Submission = {
  courseId: number;
  title: string;
  storagePath: string;
  fileHash: string;
};

type Claim = { contentId: number; action: 'generate' | 'wait' | 'reuse' };

export const failureMessages: Record<ProcessingFailure['code'], string> = {
  NO_EXTRACTABLE_TEXT: 'The PDF does not contain extractable text.',
  EXTRACTION_FAILED: 'The PDF could not be processed.',
  AI_GENERATION_FAILED: 'Practice questions could not be generated.',
  PROCESSING_FAILED: 'The summary could not be processed.',
};

async function transact<T>(db: LearningDb, fn: (client: LearningClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export function questionHash(question: QuestionDraft): string {
  const options = question.options.map(normalizeSummaryText);
  // Option order does not define question identity; preserve the stored order
  // and answer index when reusing a question.
  return sha256(JSON.stringify([
    normalizeSummaryText(question.question),
    [...options].sort(),
    options[question.correctOptionIndex],
  ]));
}

export function isSupportedQuestion(question: QuestionDraft, sourceText: string): boolean {
  if (!question || typeof question !== 'object') return false;
  const strings = [question.topic, question.question, question.explanation, question.evidence];
  if (strings.some(value => typeof value !== 'string' || !normalizeSummaryText(value))) return false;
  if (!['easy', 'medium', 'hard'].includes(question.difficulty)) return false;
  if (!Array.isArray(question.options) || question.options.length !== 4 ||
      question.options.some(option => typeof option !== 'string' || !normalizeSummaryText(option))) return false;
  if (new Set(question.options.map(normalizeSummaryText)).size !== 4) return false;
  if (!Number.isInteger(question.correctOptionIndex) ||
      question.correctOptionIndex < 0 || question.correctOptionIndex > 3) return false;
  return normalizeSummaryText(sourceText).includes(normalizeSummaryText(question.evidence));
}

export class LearningRepository {
  readonly db: LearningDb;

  constructor(db: LearningDb) {
    this.db = db;
  }

  async courseExists(courseId: number): Promise<boolean> {
    const result = await this.db.query<{ id: number }>(
      'SELECT id FROM course WHERE id = $1', [courseId]
    );
    return result.rows.length === 1;
  }

  // Trusted local uploader only. No ownership column exists yet, so do NOT
  // reuse another submission ID even if the same file hash already exists.
  async createPrivateSubmission(data: Submission): Promise<number> {
    const result = await this.db.query<{ id: number }>(`
      INSERT INTO study_material (
        course_id, title, material_type, source_type, storage_path,
        file_hash, rights_confirmed, processing_status, share_approved
      ) VALUES ($1, $2, 'summary', 'admin_upload', $3, $4, true, 'pending', false)
      RETURNING id
    `, [data.courseId, data.title, data.storagePath, data.fileHash]);
    return result.rows[0].id;
  }

  async startProcessing(summaryId: number): Promise<{ fileHash: string } | null> {
    const result = await this.db.query<{ fileHash: string }>(`
      UPDATE study_material
      SET processing_status = 'processing', failure_code = NULL
      WHERE id = $1 AND material_type = 'summary' AND source_type = 'admin_upload'
        AND rights_confirmed = true AND processing_status = 'pending'
        AND file_hash IS NOT NULL
      RETURNING file_hash AS "fileHash"
    `, [summaryId]);
    return result.rows[0] ?? null;
  }

  async markFailed(summaryId: number, code: ProcessingFailure['code']): Promise<void> {
    await this.db.query(`
      UPDATE study_material SET processing_status = 'failed', failure_code = $2
      WHERE id = $1 AND material_type = 'summary'
        AND processing_status = 'processing'
    `, [summaryId, code]);
  }

  async attachContent(summaryId: number, contentHash: string, text: string): Promise<Claim> {
    return transact(this.db, async client => {
      // The UNIQUE constraint and row lock decide who generates questions.
      // This prevents simultaneous uploads from both claiming the same text.
      await client.query(`
        INSERT INTO study_content(content_hash, extracted_text)
        VALUES ($1, $2) ON CONFLICT (content_hash) DO NOTHING
      `, [contentHash, text]);

      const result = await client.query<{ id: number; status: string }>(`
        SELECT id, generation_status AS status
        FROM study_content WHERE content_hash = $1 FOR UPDATE
      `, [contentHash]);
      const content = result.rows[0];
      if (!content) throw new Error('Content unavailable');

      const linked = await client.query<{ id: number }>(`
        UPDATE study_material SET content_id = $2
        WHERE id = $1 AND material_type = 'summary' AND rights_confirmed = true
          AND processing_status = 'processing' AND content_id IS NULL
        RETURNING id
      `, [summaryId, content.id]);
      if (!linked.rows.length) throw new Error('Submission is no longer processable');

      if (content.status === 'completed') {
        await client.query(`
          UPDATE study_material SET processing_status = 'ready', failure_code = NULL
          WHERE id = $1
        `, [summaryId]);
        return { contentId: content.id, action: 'reuse' };
      }
      if (content.status === 'processing') {
        return { contentId: content.id, action: 'wait' };
      }
      // New content, or a previous failed generation: claim it for this job.
      await client.query(`
        UPDATE study_content SET generation_status = 'processing' WHERE id = $1
      `, [content.id]);
      return { contentId: content.id, action: 'generate' };
    });
  }

  async completeGeneration(contentId: number, questions: QuestionDraft[]): Promise<void> {
    await transact(this.db, async client => {
      const content = await client.query<{ extracted_text: string }>(`
        SELECT extracted_text FROM study_content
        WHERE id = $1 AND generation_status = 'processing' FOR UPDATE
      `, [contentId]);
      if (!content.rows.length) throw new Error('Generation claim unavailable');
      for (const question of questions) {
        // Defense in depth; callers must not bypass the AI-output checks.
        if (!isSupportedQuestion(question, content.rows[0].extracted_text)) continue;

        const hash = questionHash(question);
        await client.query(`
          INSERT INTO question (
            question_hash, topic, question_text, difficulty, options,
            correct_option_index, explanation, is_validated
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, true)
          ON CONFLICT (question_hash) DO NOTHING
        `, [hash, question.topic.trim(), question.question.trim(),
          question.difficulty, question.options.map(option => option.trim()),
          question.correctOptionIndex, question.explanation.trim()]);
        const stored = await client.query<{
          id: number; topic: string; explanation: string; is_validated: boolean
        }>(`
          SELECT id, topic, explanation, is_validated FROM question
          WHERE question_hash = $1
        `, [hash]);
        const row = stored.rows[0];
        // Reuse only the same validated public-facing content. In particular,
        // don't link an explanation from a different private source that
        // differs from the explanation generated for this source.
        if (!row || !row.is_validated ||
            normalizeSummaryText(row.topic) !== normalizeSummaryText(question.topic) ||
            normalizeSummaryText(row.explanation) !== normalizeSummaryText(question.explanation)) continue;
        await client.query(`
          INSERT INTO content_question(content_id, question_id)
          VALUES ($1, $2) ON CONFLICT DO NOTHING
        `, [contentId, row.id]);
      }
      await client.query(`
        UPDATE study_content SET generation_status = 'completed' WHERE id = $1
      `, [contentId]);
      await client.query(`
        UPDATE study_material SET processing_status = 'ready', failure_code = NULL
        WHERE content_id = $1 AND processing_status = 'processing'
      `, [contentId]);
    });
  }

  async failGeneration(
    contentId: number, code: 'AI_GENERATION_FAILED' | 'PROCESSING_FAILED' = 'AI_GENERATION_FAILED',
  ): Promise<void> {
    await transact(this.db, async client => {
      const changed = await client.query<{ id: number }>(`
        UPDATE study_content SET generation_status = 'failed'
        WHERE id = $1 AND generation_status = 'processing' RETURNING id
      `, [contentId]);
      if (!changed.rows.length) return;
      await client.query(`
        UPDATE study_material
        SET processing_status = 'failed', failure_code = $2
        WHERE content_id = $1 AND processing_status = 'processing'
      `, [contentId, code]);
    });
  }

  // Internal only until caller ownership / admin authorization is implemented.
  async getProcessing(summaryId: number): Promise<ProcessingResult | null> {
    const result = await this.db.query<{
      summaryId: number; courseId: number; status: ProcessingResult['status'];
      shareApproved: boolean; questionsGenerated: number;
      failureCode: ProcessingFailure['code'] | null
    }>(`
      SELECT m.id AS "summaryId", m.course_id AS "courseId",
        m.processing_status AS status, m.share_approved AS "shareApproved",
        CASE WHEN m.processing_status = 'ready' THEN (
          SELECT count(*)::integer FROM content_question cq
          JOIN question q ON q.id = cq.question_id
          WHERE cq.content_id = m.content_id AND q.is_validated = true
        ) ELSE 0 END AS "questionsGenerated",
        m.failure_code AS "failureCode"
      FROM study_material m WHERE m.id = $1 AND m.material_type = 'summary'
        AND m.processing_status IS NOT NULL
    `, [summaryId]);
    const row = result.rows[0];
    if (!row) return null;
    const { failureCode, ...status } = row;
    return { ...status, failure: failureCode ? { code: failureCode, message: failureMessages[failureCode] } : null };
  }

  async getPublicQuestions(courseId: number): Promise<PublicQuestion[]> {
    const result = await this.db.query<PublicQuestion>(`
      SELECT DISTINCT q.id, m.course_id AS "courseId", 'multiple_choice' AS type,
        q.topic, q.question_text AS question, q.options, q.difficulty
      FROM study_material m
      JOIN study_content c ON c.id = m.content_id
      JOIN content_question cq ON cq.content_id = c.id
      JOIN question q ON q.id = cq.question_id
      WHERE m.course_id = $1 AND m.material_type = 'summary'
        AND m.share_approved = true AND m.processing_status = 'ready'
        AND m.rights_confirmed = true AND c.generation_status = 'completed'
        AND q.is_validated = true
      ORDER BY q.id
    `, [courseId]);
    return result.rows;
  }

  async checkPublicAnswer(questionId: number, selected: number): Promise<AnswerResult | null> {
    if (!Number.isInteger(selected) || selected < 0 || selected > 3) throw new Error('Invalid option index');
    const result = await this.db.query<{
      questionId: number; correctOptionIndex: number; explanation: string
    }>(`
      SELECT q.id AS "questionId", q.correct_option_index AS "correctOptionIndex",
        q.explanation FROM question q
      WHERE q.id = $1 AND q.is_validated = true AND EXISTS (
        SELECT 1 FROM content_question cq
        JOIN study_content c ON c.id = cq.content_id
        JOIN study_material m ON m.content_id = c.id
        WHERE cq.question_id = q.id AND c.generation_status = 'completed'
          AND m.material_type = 'summary' AND m.share_approved = true
          AND m.rights_confirmed = true AND m.processing_status = 'ready'
      )
    `, [questionId]);
    const row = result.rows[0];
    return row ? { ...row, isCorrect: row.correctOptionIndex === selected } : null;
  }
}
