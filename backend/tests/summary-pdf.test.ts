import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_PDF_BYTES,
  SummaryPdfError,
  normalizeSummaryText,
  prepareSummaryPdf,
  sha256,
  validateSummaryPdf,
} from '../src/services/summary-pdf.ts';

// Minimal real PDF fixture. The metadata can change while the visible text
// remains identical, demonstrating file deduplication vs text deduplication.
function pdf(text: string, metadata = 'Fixture'): Buffer {
  const escaped = text.replace(/([\\()])/g, '\\$1');
  const stream = text ? `BT /F1 18 Tf 72 720 Td (${escaped}) Tj ET` : '';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    `<< /Title (${metadata}) >>`,
  ];
  let document = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, body] of objects.entries()) {
    offsets.push(Buffer.byteLength(document));
    document += `${index + 1} 0 obj\n${body}\nendobj\n`;
  }
  const xref = Buffer.byteLength(document);
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    document += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(document);
}

const hasCode = (code: string) => (error: unknown) =>
  error instanceof SummaryPdfError && error.code === code;

test('rejects an empty file', () => {
  assert.throws(() => validateSummaryPdf(Buffer.alloc(0)), hasCode('INVALID_PDF'));
});

test('rejects bytes that are not PDF', () => {
  assert.throws(() => validateSummaryPdf(Buffer.from('fake PDF')), hasCode('INVALID_PDF'));
});

test('rejects files larger than 10 MiB', () => {
  const file = Buffer.alloc(MAX_PDF_BYTES + 1);
  file.write('%PDF-');
  assert.throws(() => validateSummaryPdf(file), hasCode('FILE_TOO_LARGE'));
});

test('accepts the 10 MiB boundary for initial validation', () => {
  const file = Buffer.alloc(MAX_PDF_BYTES);
  file.write('%PDF-');
  assert.doesNotThrow(() => validateSummaryPdf(file));
});

test('normalizes whitespace and Unicode but preserves case and punctuation', () => {
  assert.equal(normalizeSummaryText('  cafe\u0301\r\n  DFA!  '), 'café DFA!');
  assert.notEqual(sha256(normalizeSummaryText('DFA')), sha256(normalizeSummaryText('dfa')));
});

test('extracts text from a real PDF', async () => {
  const file = pdf('Deterministic finite automaton');
  const prepared = await prepareSummaryPdf(file);
  assert.equal(prepared.text, 'Deterministic finite automaton');
  assert.equal(prepared.pageCount, 1);
  assert.equal(prepared.fileHash, sha256(file));
  assert.equal(prepared.contentHash, sha256(prepared.text));
});

test('different PDF metadata changes file hash but not content hash', async () => {
  const a = await prepareSummaryPdf(pdf('State machine', 'A'));
  const b = await prepareSummaryPdf(pdf('State machine', 'B'));
  assert.notEqual(a.fileHash, b.fileHash);
  assert.equal(a.contentHash, b.contentHash);
});

test('different text produces a different content hash', async () => {
  const a = await prepareSummaryPdf(pdf('State A'));
  const b = await prepareSummaryPdf(pdf('State B'));
  assert.notEqual(a.contentHash, b.contentHash);
});

test('PDF with no text rejects with the contract failure code', async () => {
  await assert.rejects(() => prepareSummaryPdf(pdf('')), hasCode('NO_EXTRACTABLE_TEXT'));
});

test('corrupt PDF with a valid signature rejects during parsing', async () => {
  await assert.rejects(
    () => prepareSummaryPdf(Buffer.from('%PDF-1.4\nnot a PDF')),
    hasCode('EXTRACTION_FAILED'),
  );
});
