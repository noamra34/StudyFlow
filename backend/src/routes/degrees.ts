
import { Router } from 'express';

import type {
  Degree,
  StudyYear,
  ApiError
} from '../../../shared/api-types.ts';

import { pool } from '../db/pool.ts';

import {
  getDegrees,
  degreeExists,
  getYearsByDegree
} from '../repositories/catalog.repository.ts';

import { isValidId } from '../utils/validation.ts';

export const degrees = Router();

// GET /api/degrees
degrees.get<{}, Degree[] | ApiError>(
  '/degrees',
  async (_req, res, next) => {

    if (!pool) {
      res.status(503).json({
        error: {
          code: 'DB_UNAVAILABLE',
          message: 'Database unavailable'
        }
      });
      return;
    }

    try {
      const result = await getDegrees(pool);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/degrees/:id/years
degrees.get<{ id: string }, StudyYear[] | ApiError>(
  '/degrees/:id/years',
  async (req, res, next) => {

    if (!isValidId(req.params.id)) {
      res.status(400).json({
        error: {
          code: 'INVALID_ID',
          message: 'Invalid degree ID'
        }
      });
      return;
    }

    const degreeId = Number(req.params.id);

    if (!pool) {
      res.status(503).json({
        error: {
          code: 'DB_UNAVAILABLE',
          message: 'Database unavailable'
        }
      });
      return;
    }

    try {

      if (!(await degreeExists(pool, degreeId))) {
        res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: 'Degree not found'
          }
        });
        return;
      }

      const result = await getYearsByDegree(
        pool,
        degreeId
      );

      res.status(200).json(result);

    } catch (error) {
      next(error);
    }
  }
);
