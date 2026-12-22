import path from 'node:path';
import { stat, readFile } from 'node:fs/promises';
import {
  MAX_PDF_BYTES,
  SummaryPdfError,
  prepareSummaryPdf,
} from '../src/services/summary-pdf.ts';

// Local development only. No database writes, AI calls, or public API route.
async function main(): Promise<void> {
  const [filePath, ...extraArgs] = process.argv.slice(2);
  if (!filePath || extraArgs.length || path.extname(filePath).toLowerCase() !== '.pdf') {
    throw new Error('Usage: node scripts/inspect-summary.ts <file.pdf>');
  }

  const info = await stat(filePath);
  if (!info.isFile()) throw new Error('File not found');
  if (info.size > MAX_PDF_BYTES) {
    throw new SummaryPdfError('FILE_TOO_LARGE', 'Maximum file size is 10 MiB');
  }

  const result = await prepareSummaryPdf(await readFile(filePath));

  // Report technical metadata, not the user's private extracted text.
  console.log(JSON.stringify({
    pageCount: result.pageCount,
    extractedCharacters: result.text.length,
    fileHash: result.fileHash,
    contentHash: result.contentHash,
  }, null, 2));
}

try {
  await main();
} catch (error) {
  console.error(error instanceof SummaryPdfError
    ? `${error.code}: ${error.message}`
    : 'Could not inspect the PDF. Check the file path and usage.');
  process.exitCode = 1;
}
