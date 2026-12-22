import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import {
  LearningRepository, type QuestionDraft, type ProcessingResult, isSupportedQuestion,
} from '../repositories/learning.repository.ts';
import { isValidId } from '../utils/validation.ts';
import { prepareSummaryPdf, sha256, validateSummaryPdf, SummaryPdfError } from './summary-pdf.ts';

// Same input/output shape as Max's generateQuestionsFromSummary.
// The caller supplies the provider; no API key or external network is needed here.
export type QuestionGenerator = (sourceText: string, count?: number) => Promise<QuestionDraft[]>;

type LocalUpload = {
  courseId: number;
  title: string;
  rightsConfirmed: boolean;
  file: Uint8Array;
};

// Trusted server-side use only, not a public HTTP handler.
export async function registerLocalSummary(
  repository: LearningRepository,
  upload: LocalUpload,
  uploadDirectory: string,
): Promise<ProcessingResult> {
  if (!isValidId(String(upload.courseId))) throw new Error('Invalid course ID');
  if (typeof upload.title !== 'string' || !upload.title.trim() || upload.title.trim().length > 200) {
    throw new Error('Invalid title');
  }
  if (upload.rightsConfirmed !== true) throw new Error('Permission to process is required');
  validateSummaryPdf(upload.file);
  if (!await repository.courseExists(upload.courseId)) throw new Error('Course not found');

  const filename = `${randomUUID()}.pdf`;
  await mkdir(uploadDirectory, { recursive: true });
  const fullPath = path.join(uploadDirectory, filename);
  await writeFile(fullPath, upload.file, { flag: 'wx' });
  let summaryId: number;
  try {
    summaryId = await repository.createPrivateSubmission({
      courseId: upload.courseId, title: upload.title.trim(),
      storagePath: filename, fileHash: sha256(upload.file),
    });
  } catch (error) {
    await unlink(fullPath).catch(() => {});
    throw error;
  }
  return {
    summaryId, courseId: upload.courseId, status: 'pending', shareApproved: false,
    questionsGenerated: 0, failure: null,
  };
}

// Chunk without cutting words when practical. Work in UTF-16 code units to
// match the AI module's exact 6000-character limit, avoiding split surrogates.
export function splitForGeneration(text: string, limit = 6000): string[] {
  if (!Number.isInteger(limit) || limit < 2) throw new Error('Invalid chunk size');
  const chunks: string[] = [];
  let remaining = text.trim();
  while (remaining.length > limit) {
    let end = limit;
    const space = remaining.lastIndexOf(' ', limit);
    const line = remaining.lastIndexOf('\n', limit);
    const boundary = Math.max(space, line);
    if (boundary > Math.floor(limit / 2)) end = boundary;
    const last = remaining.charCodeAt(end - 1);
    if (last >= 0xd800 && last <= 0xdbff) end--;
    chunks.push(remaining.slice(0, end).trim());
    remaining = remaining.slice(end).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks.filter(Boolean);
}

export async function generateValidatedQuestions(
  text: string, generate: QuestionGenerator,
): Promise<QuestionDraft[]> {
  const chunks = splitForGeneration(text);
  // MVP cost control: at most five provider calls per summary, even for long
  // PDFs. Sample chunks across the full document; no promise of exhaustive
  // question coverage. This policy still needs team approval.
  const sample = chunks.length <= 5 ? chunks : Array.from({ length: 5 }, (_, i) =>
    chunks[Math.floor(i * (chunks.length - 1) / 4)]
  );
  const questions: QuestionDraft[] = [];
  for (const chunk of sample) {
    const result = await generate(chunk, 3);
    if (!Array.isArray(result)) throw new Error('Invalid generator response');
    questions.push(...result.slice(0, 3).filter(question => isSupportedQuestion(question, chunk)));
  }
  return questions;
}

// Internal worker operation; calling it with a real provider is permitted
// only after the team approves the provider's treatment of student material.
export async function processSummary(
  repository: LearningRepository,
  summaryId: number,
  file: Uint8Array,
  generate: QuestionGenerator,
): Promise<ProcessingResult | null> {
  const claim = await repository.startProcessing(summaryId);
  if (!claim) return repository.getProcessing(summaryId);

  let prepared;
  try {
    if (sha256(file) !== claim.fileHash) throw new Error('File checksum mismatch');
    prepared = await prepareSummaryPdf(file);
  } catch (error) {
    await repository.markFailed(summaryId,
      error instanceof SummaryPdfError && error.code === 'NO_EXTRACTABLE_TEXT'
        ? 'NO_EXTRACTABLE_TEXT' : 'EXTRACTION_FAILED');
    return repository.getProcessing(summaryId);
  }

  let content;
  try {
    content = await repository.attachContent(summaryId, prepared.contentHash, prepared.text);
  } catch {
    await repository.markFailed(summaryId, 'PROCESSING_FAILED');
    return repository.getProcessing(summaryId);
  }

  if (content.action === 'generate') {
    let questions;
    try {
      questions = await generateValidatedQuestions(prepared.text, generate);
    } catch {
      await repository.failGeneration(content.contentId);
      return repository.getProcessing(summaryId);
    }
    try {
      await repository.completeGeneration(content.contentId, questions);
    } catch {
      // Preserve consistency if question insertion fails.
      await repository.failGeneration(content.contentId, 'PROCESSING_FAILED');
      return repository.getProcessing(summaryId);
    }
  }
  return repository.getProcessing(summaryId);
}
