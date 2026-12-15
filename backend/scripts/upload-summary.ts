
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import {
  mkdir,
  stat,
  readFile,
  writeFile,
  unlink
} from 'node:fs/promises';

import { pool } from '../src/db/pool.ts';
import { isValidId } from '../src/utils/validation.ts';

import {
  courseExists
} from '../src/repositories/catalog.repository.ts';

const MAX_FILE_SIZE = 10 * 1024 * 1024;

class UploadError extends Error {}

async function main() {

  const [
    courseIdInput,
    sourcePath,
    title,
    approvalFlag,
    ...extraArgs
  ] = process.argv.slice(2);

  // 1. Validate arguments
  if (
    !courseIdInput ||
    !sourcePath ||
    !title ||
    extraArgs.length > 0 ||
    (approvalFlag && approvalFlag !== '--approve')
  ) {
    throw new UploadError(
      'Usage: npm run upload:summary -- <courseId> <filePath> <title> [--approve]'
    );
  }

  // 2. Validate course ID
  if (!isValidId(courseIdInput)) {
    throw new UploadError('Invalid course ID');
  }

  const courseId = Number(courseIdInput);
  const cleanTitle = title.trim();

  if (!cleanTitle) {
    throw new UploadError('Title cannot be empty');
  }

  // 3. Check database and course
  if (!pool) {
    throw new UploadError('Database unavailable');
  }

  if (!(await courseExists(pool, courseId))) {
    throw new UploadError('Course not found');
  }

  // 4. Validate file extension
  if (path.extname(sourcePath).toLowerCase() !== '.pdf') {
    throw new UploadError('Only PDF files are allowed');
  }

  // 5. Validate file size and existence
  const fileInfo = await stat(sourcePath).catch(() => null);

  if (!fileInfo || !fileInfo.isFile()) {
    throw new UploadError('File not found');
  }

  if (
    fileInfo.size === 0 ||
    fileInfo.size > MAX_FILE_SIZE
  ) {
    throw new UploadError(
      'File must be between 1 byte and 10 MB'
    );
  }

  // 6. Check PDF signature
  const fileBuffer = await readFile(sourcePath);

  if (fileBuffer.length > MAX_FILE_SIZE) {
    throw new UploadError('File exceeds 10 MB');
  }

  if (fileBuffer.subarray(0, 5).toString() !== '%PDF-') {
    throw new UploadError('Invalid PDF signature');
  }

  // 7. Generate a unique filename
  const filename = `${randomUUID()}.pdf`;

  const uploadDir = path.resolve(
    process.env.UPLOAD_DIR ?? './uploads'
  );

  await mkdir(uploadDir, { recursive: true });

  const destination = path.join(uploadDir, filename);

  // 8. Sharing approval is explicit
  const shareApproved = approvalFlag === '--approve';

  // 9. Save the file
  await writeFile(destination, fileBuffer, {
    flag: 'wx'
  });

  // 10. Save metadata in PostgreSQL
  let materialId: number;

  try {
    const result = await pool.query<{ id: number }>(`
      INSERT INTO study_material (
        course_id,
        title,
        material_type,
        source_type,
        storage_path,
        share_approved
      )
      VALUES (
        $1,
        $2,
        'summary',
        'admin_upload',
        $3,
        $4
      )
      RETURNING id
    `, [
      courseId,
      cleanTitle,
      filename,
      shareApproved
    ]);

    materialId = result.rows[0].id;

  } catch {
    // Attempt to remove file if the insert fails
    await unlink(destination).catch(() => {
      console.error('File cleanup failed');
    });

    throw new UploadError(
      'Failed to save material in database'
    );
  }

  // 11. Display result
  console.log('Summary uploaded successfully');
  console.log('Material ID:', materialId);
  console.log('Course ID:', courseId);
  console.log('Title:', cleanTitle);
  console.log('Filename:', filename);
  console.log('Share approved:', shareApproved);

  if (shareApproved) {
    console.log(
      `Open URL: /api/materials/${materialId}/file`
    );
  }
}

try {
  await main();
} catch (error) {
  console.error(
    'Upload failed:',
    error instanceof UploadError
      ? error.message
      : 'Unexpected upload error'
  );

  process.exitCode = 1;
} finally {
  await pool?.end();
}
