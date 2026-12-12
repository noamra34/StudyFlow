import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { Client } from 'pg';

export function createClient() {
  const { DATABASE_URL } = parseEnv(readFileSync(new URL('.env', import.meta.url), 'utf8'));
  if (!DATABASE_URL) throw new Error('Missing DATABASE_URL');

  // Pass connection fields separately so URL options cannot override TLS checks.
  const url = new URL(DATABASE_URL);
  return new Client({
    host: url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ssl: {
      rejectUnauthorized: true,
      ca: readFileSync(new URL('./prod-ca-2021.crt', import.meta.url), 'utf8'),
    },
    connectionTimeoutMillis: 10000,
    query_timeout: 10000,
  });
}
