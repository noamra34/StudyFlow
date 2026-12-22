import { createHash } from 'node:crypto';
import { PDFParse } from 'pdf-parse';

export const MAX_PDF_BYTES = 10 * 1024 * 1024;

export type SummaryPdfErrorCode =
  | 'FILE_TOO_LARGE'
  | 'INVALID_PDF'
  | 'NO_EXTRACTABLE_TEXT'
  | 'EXTRACTION_FAILED';

export class SummaryPdfError extends Error {
  readonly code: SummaryPdfErrorCode;

  constructor(code: SummaryPdfErrorCode, message: string) {
    super(message);
    this.name = 'SummaryPdfError';
    this.code = code;
  }
}

export type PreparedSummary = {
  fileHash: string;
  contentHash: string;
  text: string;
  pageCount: number;
};

// Validate actual file bytes, not just the filename or Content-Type.
// The parser must still check that the PDF can be opened.
export function validateSummaryPdf(file: Uint8Array): void {
  if (file.byteLength > MAX_PDF_BYTES) {
    throw new SummaryPdfError('FILE_TOO_LARGE', 'Maximum file size is 10 MiB');
  }

  const signature = Buffer.from(file.subarray(0, 5)).toString('ascii');
  if (file.byteLength < 5 || signature !== '%PDF-') {
    throw new SummaryPdfError('INVALID_PDF', 'The submitted PDF is invalid');
  }
}

export function sha256(value: Uint8Array | string): string {
  return createHash('sha256').update(value).digest('hex');
}

// Exact text deduplication after Unicode and whitespace normalization.
// Preserve case, punctuation, letters and numbers. Keep the original extracted
// text separately; this normalization is only for comparing content.
export function normalizeSummaryText(text: string): string {
  return text.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

export async function prepareSummaryPdf(file: Uint8Array): Promise<PreparedSummary> {
  validateSummaryPdf(file);

  const fileHash = sha256(file);
  let text: string;
  let pageCount: number;

  try {
    // Copy the bytes because PDF.js may transfer its input buffer internally.
    const parser = new PDFParse({
      data: new Uint8Array(file),
      isEvalSupported: false,
      stopAtErrors: true,
    });

    try {
      const result = await parser.getText({ pageJoiner: '' });

      // Exclude library-generated page labels from the content fingerprint.
      text = result.pages.map(page => page.text).join('\n\n').trim();
      pageCount = result.total;
    } finally {
      await parser.destroy();
    }
  } catch {
    throw new SummaryPdfError(
      'EXTRACTION_FAILED',
      'The PDF could not be processed.',
    );
  }

  const normalized = normalizeSummaryText(text);
  if (!normalized) {
    throw new SummaryPdfError(
      'NO_EXTRACTABLE_TEXT',
      'The PDF does not contain extractable text.',
    );
  }

  return {
    fileHash,
    contentHash: sha256(normalized),
    text,
    pageCount,
  };
}
