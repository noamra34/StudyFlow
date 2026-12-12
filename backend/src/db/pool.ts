import { Pool } from 'pg';

export const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 })
  : null;

pool?.on('error', () => console.error('Idle database connection failed'));
