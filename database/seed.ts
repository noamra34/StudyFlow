import type { Client } from 'pg';
import { createClient } from './connection.ts';

const courses = {
  'DEMO-100': 'מבוא לתכנות',
  'DEMO-101': 'אלגוריתמים',
  'DEMO-102': 'אלגברה לינארית',
  'DEMO-103': 'מבני נתונים',
  'DEMO-104': 'חישוביות וסיבוכיות',
  'DEMO-105': 'פיזיקה',
  'DEMO-106': 'מעגלים חשמליים',
  'DEMO-107': 'מערכות בקרה',
  'DEMO-108': 'פרויקט גמר',
};

const degrees: Record<string, (keyof typeof courses)[][]> = {
  'מדעי המחשב': [
    ['DEMO-100', 'DEMO-102'],
    ['DEMO-103', 'DEMO-101'],
    ['DEMO-104'],
  ],
  'הנדסת חשמל': [
    ['DEMO-102', 'DEMO-105'],
    ['DEMO-106'],
    ['DEMO-107'],
    ['DEMO-108'],
  ],
};

export async function seed(client: Client) {
  await client.query('BEGIN');
  try {
    for (const [code, name] of Object.entries(courses)) {
      await client.query(
        'INSERT INTO public.course (course_code, name) VALUES ($1, $2) ON CONFLICT (course_code) DO NOTHING',
        [code, name],
      );
    }

    for (const [degree, years] of Object.entries(degrees)) {
      await client.query('INSERT INTO public.degree (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [degree]);
      for (const [index, codes] of years.entries()) {
        const year = index + 1;
        await client.query(
          `INSERT INTO public.study_year (degree_id, year_number)
           VALUES ((SELECT id FROM public.degree WHERE name = $1), $2)
           ON CONFLICT (degree_id, year_number) DO NOTHING`,
          [degree, year],
        );
        for (const code of codes) {
          // A conflicting code with a different title must never be assigned.
          const result = await client.query<{ year_id: number; course_id: number }>(
            `SELECT y.id AS year_id, c.id AS course_id
             FROM public.study_year y JOIN public.degree d ON d.id = y.degree_id
             CROSS JOIN public.course c
             WHERE d.name = $1 AND y.year_number = $2 AND c.course_code = $3 AND c.name = $4`,
            [degree, year, code, courses[code]],
          );
          const ids = result.rows[0];
          if (!ids) throw new Error('Course mismatch or missing year');
          await client.query(
            `INSERT INTO public.course_assignment (study_year_id, course_id)
             VALUES ($1, $2) ON CONFLICT (study_year_id, course_id) DO NOTHING`,
            [ids.year_id, ids.course_id],
          );
        }
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main() {
  const client = createClient();
  try {
    await client.connect();
    await seed(client);
    console.log('Demo catalog ready.');
  } finally {
    await client.end();
  }
}

if (import.meta.main) {
  main().catch(() => {
    console.error('Seed failed. Check the connection, permissions, schema and demo course codes.');
    process.exitCode = 1;
  });
}
