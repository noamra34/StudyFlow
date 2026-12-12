
import type { Pool } from 'pg';
import type { Summary } from '../../../shared/api-types.ts';

type SummaryRow = Omit<Summary, 'openUrl'>;

export async function getSummariesByCourse(
  db: Pool,
  courseId: number
): Promise<Summary[]> {

  const result = await db.query<SummaryRow>(`
    SELECT
      id,
      course_id AS "courseId",
      title
    FROM study_material
    WHERE course_id = $1
      AND material_type = 'summary'
      AND share_approved = true
    ORDER BY id
  `, [courseId]);

  return result.rows.map(row => ({
    ...row,
    openUrl: `/api/materials/${row.id}/file`
  }));
}


type MaterialFile = {
  id: number;
  sourceType: 'admin_upload' | 'huggingface';
  storagePath: string | null;
  sourceUrl: string | null;
};

export async function getMaterialFile(
  db: Pool,
  materialId: number
): Promise<MaterialFile | null> {

  const result = await db.query<MaterialFile>(`
    SELECT
      id,
      source_type AS "sourceType",
      storage_path AS "storagePath",
      source_url AS "sourceUrl"
    FROM study_material
    WHERE id = $1
      AND material_type = 'summary'
      AND share_approved = true
  `, [materialId]);

  return result.rows[0] ?? null;
}
