
import type { Pool } from 'pg';

import type {
  Degree,
  StudyYear,
  Course
} from '../../../shared/api-types.ts';

// Get all degrees
export async function getDegrees(
  db: Pool
): Promise<Degree[]> {

  const result = await db.query<Degree>(`
    SELECT id, name
    FROM degree
    ORDER BY id
  `);

  return result.rows;
}

// Check if degree exists
export async function degreeExists(
  db: Pool,
  degreeId: number
): Promise<boolean> {

  const result = await db.query<{ exists: boolean }>(`
    SELECT EXISTS (
      SELECT 1 FROM degree WHERE id = $1
    ) AS exists
  `, [degreeId]);

  return result.rows[0].exists;
}

// Get study years by degree
export async function getYearsByDegree(
  db: Pool,
  degreeId: number
): Promise<StudyYear[]> {

  const result = await db.query<StudyYear>(`
    SELECT
      id,
      degree_id AS "degreeId",
      year_number AS "yearNumber"
    FROM study_year
    WHERE degree_id = $1
    ORDER BY year_number
  `, [degreeId]);

  return result.rows;
}

// Check if study year exists
export async function yearExists(
  db: Pool,
  yearId: number
): Promise<boolean> {

  const result = await db.query<{ exists: boolean }>(`
    SELECT EXISTS (
      SELECT 1 FROM study_year WHERE id = $1
    ) AS exists
  `, [yearId]);

  return result.rows[0].exists;
}

// Get courses by study year
export async function getCoursesByYear(
  db: Pool,
  yearId: number
): Promise<Course[]> {

  const result = await db.query<Course>(`
    SELECT
      c.id,
      c.name,
      c.course_code AS "courseCode"
    FROM course c
    JOIN course_assignment ca
      ON ca.course_id = c.id
    WHERE ca.study_year_id = $1
    ORDER BY c.id
  `, [yearId]);

  return result.rows;
}


export async function courseExists(
  db: Pool,
  courseId: number
): Promise<boolean> {

  const result = await db.query<{ exists: boolean }>(`
    SELECT EXISTS (
      SELECT 1 FROM course WHERE id = $1
    ) AS exists
  `, [courseId]);

  return result.rows[0].exists;
}
