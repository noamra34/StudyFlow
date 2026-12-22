import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import express from 'express';
import { createQuestionsRouter } from '../src/routes/questions.ts';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import type { QueryResultRow } from 'pg';
import {
  LearningRepository, type LearningDb, type QuestionDraft, questionHash,
} from '../src/repositories/learning.repository.ts';
import {
  registerLocalSummary, processSummary, generateValidatedQuestions, type QuestionGenerator,
} from '../src/services/summary-processing.ts';

// Synthetic, real PDFs; never send these tests to an external AI service.
function pdf(text: string, title = 'Fixture'): Buffer {
  const escaped = text.replace(/([\\()])/g, '\\$1');
  const stream = text ? `BT /F1 18 Tf 72 720 Td (${escaped}) Tj ET` : '';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    `<< /Title (${title}) >>`,
  ];
  let output = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const [i, body] of objects.entries()) {
    offsets.push(Buffer.byteLength(output));
    output += `${i + 1} 0 obj\n${body}\nendobj\n`;
  }
  const xref = Buffer.byteLength(output);
  output += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) output += `${String(offset).padStart(10, '0')} 00000 n \n`;
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(output);
}

const draft: QuestionDraft = {
  topic: 'Automata',
  question: 'What is a DFA?',
  difficulty: 'easy',
  options: ['Finite automaton', 'Stack', 'Queue', 'Tree'],
  correctOptionIndex: 0,
  explanation: 'A DFA is a finite automaton.',
  evidence: 'DFA is a finite automaton',
};

test('question fingerprint is independent of choice order', () => {
  assert.equal(questionHash(draft), questionHash({
    ...draft, options: ['Stack', 'Finite automaton', 'Queue', 'Tree'], correctOptionIndex: 1,
  }));
  assert.notEqual(questionHash(draft), questionHash({ ...draft, correctOptionIndex: 1 }));
});

test('AI requests are limited to five chunks and 6000 characters each', async () => {
  let calls = 0;
  const questions = await generateValidatedQuestions('word '.repeat(10000), async source => {
    calls++;
    assert.ok(source.length <= 6000);
    return [];
  });
  assert.equal(calls, 5);
  assert.deepEqual(questions, []);
});

test('Sprint 2 database integration (isolated, no external services)', async t => {
  const database = new PGlite();
  const uploads = await mkdtemp(path.join(tmpdir(), 'studyflow-test-'));
  try {
    // Apply Eden's actual migrations, never a separately invented schema.
    const migrationDir = process.env.STUDYFLOW_MIGRATIONS_DIR ??
      fileURLToPath(new URL('../../database/migrations/', import.meta.url));
    for (const filename of ['StudyFlow_Sprint1_Schema.sql', 'StudyFlow_Sprint2_Content_Questions.sql']) {
      await database.exec(await readFile(path.join(migrationDir, filename), 'utf8'));
    }

    // Tests run sequentially on one in-memory PostgreSQL connection. Production
    // uses pg.Pool, separate clients and PostgreSQL row locks.
    const query = <Row extends QueryResultRow>(sql: string, values?: unknown[]) =>
      database.query<Row>(sql, values);
    const adapter: LearningDb = {
      query,
      async connect() { return { query, release() {} }; },
    };
    const repo = new LearningRepository(adapter);
    const courseId = (await database.query<{ id: number }>(
      "INSERT INTO course(name) VALUES ('Automata') RETURNING id"
    )).rows[0].id;
    const submit = (file: Buffer, rightsConfirmed = true) => registerLocalSummary(repo, {
      courseId, title: 'Summary', file, rightsConfirmed,
    }, uploads);
    const count = async (table: 'study_content' | 'question' | 'content_question' | 'study_material') =>
      (await database.query<{ count: number }>(`SELECT count(*)::integer AS count FROM ${table}`)).rows[0].count;

    const fileA = pdf('DFA is a finite automaton.', 'A');
    const fileB = pdf('DFA is a finite automaton.', 'B');
    let calls = 0;
    const generate: QuestionGenerator = async () => {
      calls++;
      return [draft];
    };
    let firstId = 0;
    let secondId = 0;
    let publicQuestionId = 0;

    await t.test('requires explicit rights and a real course', async () => {
      await assert.rejects(() => submit(fileA, false));
      await assert.rejects(() => registerLocalSummary(repo, {
        courseId: 2147483647, title: 'Missing course', file: fileA, rightsConfirmed: true,
      }, uploads));
      assert.deepEqual(await readdir(uploads), []);
      assert.equal(await count('study_material'), 0);
    });

    await t.test('first submission creates private content and questions', async () => {
      const result = await submit(fileA);
      firstId = result.summaryId;
      assert.equal(result.status, 'pending');
      assert.equal(result.shareApproved, false);
      const ready = await processSummary(repo, firstId, fileA, generate);
      assert.equal(ready?.status, 'ready');
      assert.equal(ready.questionsGenerated, 1);
      assert.equal(calls, 1);
      assert.equal(await count('study_content'), 1);
      assert.equal(await count('question'), 1);
      assert.equal(await count('study_material'), 1);
      assert.equal((await readdir(uploads)).length, 1);
    });

    await t.test('different PDF, same content: distinct submissions, no new AI call', async () => {
      const result = await submit(fileB);
      secondId = result.summaryId;
      assert.notEqual(firstId, secondId);
      const ready = await processSummary(repo, secondId, fileB, generate);
      assert.equal(ready?.status, 'ready');
      assert.equal(ready.questionsGenerated, 1);
      assert.equal(calls, 1);
      assert.equal(await count('study_content'), 1);
      assert.equal(await count('question'), 1);
      assert.equal(await count('study_material'), 2);
      assert.equal((await readdir(uploads)).length, 2);
    });

    await t.test('private questions cannot be listed or answered', async () => {
      publicQuestionId = (await database.query<{ id: number }>('SELECT id FROM question')).rows[0].id;
      assert.deepEqual(await repo.getPublicQuestions(courseId), []);
      assert.equal(await repo.checkPublicAnswer(publicQuestionId, 0), null);
    });

    await t.test('explicit sharing exposes one question, never its answer in the list', async () => {
      // Simulates an authorized admin in this isolated fixture only.
      await database.query('UPDATE study_material SET share_approved = true WHERE id IN ($1,$2)', [firstId, secondId]);
      const list = await repo.getPublicQuestions(courseId);
      assert.equal(list.length, 1);
      assert.equal(list[0].id, publicQuestionId);
      assert.equal(list[0].type, 'multiple_choice');
      assert.equal('correctOptionIndex' in list[0], false);
      assert.equal('explanation' in list[0], false);
      assert.equal((await repo.checkPublicAnswer(publicQuestionId, 1))?.isCorrect, false);
      assert.equal((await repo.checkPublicAnswer(publicQuestionId, 0))?.isCorrect, true);
      await assert.rejects(() => repo.checkPublicAnswer(publicQuestionId, 4));
    });

    await t.test('guest question API matches the shared contract', async () => {
      const app = express();
      app.use(express.json());
      app.use('/api', createQuestionsRouter(repo));
      const server = app.listen(0, '127.0.0.1');
      await once(server, 'listening');
      try {
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const base = `http://127.0.0.1:${address.port}/api`;
        const listResponse = await fetch(`${base}/courses/${courseId}/questions`);
        assert.equal(listResponse.status, 200);
        assert.deepEqual(await listResponse.json(), await repo.getPublicQuestions(courseId));
        assert.equal((await fetch(`${base}/courses/invalid/questions`)).status, 400);
        assert.equal((await fetch(`${base}/courses/2147483647/questions`)).status, 404);
        const submitAnswer = (selectedOptionIndex: number, id = publicQuestionId) => fetch(
          `${base}/questions/${id}/answer`, {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ selectedOptionIndex }),
          },
        );
        const response = await submitAnswer(1);
        assert.equal(response.status, 200);
        assert.equal((await response.json()).isCorrect, false);
        assert.equal((await submitAnswer(4)).status, 400);
        assert.equal((await submitAnswer(0, 2147483647)).status, 404);
        assert.equal((await fetch(`${base}/questions/${publicQuestionId}/answer`, {
          method: 'POST', headers: { 'content-type': 'text/plain' }, body: '0',
        })).status, 415);
      } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    });

    await t.test('new content reuses an identical question even if options are shuffled', async () => {
      const file = pdf('DFA is a finite automaton. Other content.');
      const result = await submit(file);
      const ready = await processSummary(repo, result.summaryId, file, async () => [{
        ...draft, options: ['Stack', 'Finite automaton', 'Tree', 'Queue'], correctOptionIndex: 1,
      }]);
      assert.equal(ready?.status, 'ready');
      assert.equal(ready.questionsGenerated, 1);
      assert.equal(await count('study_content'), 2);
      assert.equal(await count('question'), 1);
      assert.equal(await count('content_question'), 2);
      assert.equal((await repo.getPublicQuestions(courseId)).length, 1);
    });

    await t.test('an AI failure is persisted; new upload can retry safely', async () => {
      const file = pdf('A unique summary.');
      const first = await submit(file);
      const failed = await processSummary(repo, first.summaryId, file, async () => {
        throw new Error('Secret provider error');
      });
      assert.equal(failed?.status, 'failed');
      assert.equal(failed.failure?.code, 'AI_GENERATION_FAILED');
      assert.ok(!JSON.stringify(failed).includes('Secret provider error'));
      const retry = await submit(file);
      const ready = await processSummary(repo, retry.summaryId, file, async () => []);
      assert.equal(ready?.status, 'ready');
      assert.equal(ready.questionsGenerated, 0);
      assert.equal((await repo.getProcessing(first.summaryId))?.status, 'failed');
    });

    await t.test('concurrent submission waits for claimed content and reuses completed questions', async () => {
      const file = pdf('DFA is a finite automaton. Concurrent content.');
      const first = await submit(file);
      const second = await submit(file);
      let release!: (questions: QuestionDraft[]) => void;
      let started!: () => void;
      const startedPromise = new Promise<void>(resolve => { started = resolve; });
      const generatorPromise = new Promise<QuestionDraft[]>(resolve => { release = resolve; });
      const firstJob = processSummary(repo, first.summaryId, file, async () => {
        started();
        return generatorPromise;
      });
      await startedPromise;
      try {
        const waiting = await processSummary(repo, second.summaryId, file, async () => {
          throw new Error('Second upload must not generate questions');
        });
        assert.equal(waiting?.status, 'processing');
      } finally {
        release([draft]);
        await firstJob;
      }
      assert.equal((await repo.getProcessing(second.summaryId))?.status, 'ready');
      assert.equal((await repo.getProcessing(second.summaryId))?.questionsGenerated, 1);
    });

    await t.test('empty PDF and altered file return safe extraction failures', async () => {
      const file = pdf('');
      const empty = await submit(file);
      const result = await processSummary(repo, empty.summaryId, file, generate);
      assert.equal(result?.failure?.code, 'NO_EXTRACTABLE_TEXT');
      const altered = await submit(fileA);
      assert.equal((await processSummary(repo, altered.summaryId, fileB, generate))?.failure?.code, 'EXTRACTION_FAILED');
    });

    await t.test('unverified AI output is not saved', async () => {
      const file = pdf('Another summary.');
      const result = await submit(file);
      const ready = await processSummary(repo, result.summaryId, file, async () => [draft]);
      assert.equal(ready?.status, 'ready');
      assert.equal(ready.questionsGenerated, 0);
      assert.equal(await count('question'), 1);
    });
  } finally {
    await database.close();
    await rm(uploads, { recursive: true, force: true });
  }
});
