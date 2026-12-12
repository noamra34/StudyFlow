import { Router } from 'express';
import type { Health, ApiError } from '../../../shared/api-types.ts';
import { pool } from '../db/pool.ts';

export const health = Router();

health.get<{}, Health | ApiError>('/health', async (_req, res) => {
  const connected = await pool?.query('SELECT 1').catch(() => null);
  if (!connected) {
    res.status(503).json({
      error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable' },
    });
    return;
  }
  res.json({ status: 'ok' });
});
