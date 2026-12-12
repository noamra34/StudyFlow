import { createClient } from './connection.ts';

const expected = ['degree', 'study_year', 'course', 'course_assignment', 'study_material'];

async function checkTables() {
  const client = createClient();
  try {
    await client.connect();
    console.log('Connected to PostgreSQL.');
    const { rows } = await client.query<{ relname: string }>(
      `SELECT c.relname
       FROM pg_catalog.pg_class c
       JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
         AND c.relname = ANY($1::name[])`,
      [expected],
    );
    const found = new Set(rows.map(row => row.relname));
    for (const name of expected) {
      console.log(`public.${name}: ${found.has(name) ? 'present' : 'missing'}`);
    }
    if (found.size !== expected.length) process.exitCode = 1;
  } finally {
    await client.end();
  }
}

checkTables().catch((error: unknown) => {
  // Raw errors can include connection details.
  const code = (error as NodeJS.ErrnoException)?.code;
  console.error('Database check failed', code && /^[A-Z0-9_]+$/.test(code) ? code : '');
  process.exitCode = 1;
});
