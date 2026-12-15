
import { Router } from 'express';

import type {
  Course,
  ApiError
} from '../../../shared/api-types.ts';

import { pool } from '../db/pool.ts';

import {
  yearExists,
  getCoursesByYear
} from '../repositories/catalog.repository.ts';

import { isValidId } from '../utils/validation.ts';

export const years = Router();

// GET /api/years/:id/courses
years.get<{ id: string }, Course[] | ApiError>(
  '/years/:id/courses',
  async (req, res, next) => {

    if (!isValidId(req.params.id)) {
      res.status(400).json({
        error: {
          code: 'INVALID_ID',
          message: 'Invalid study year ID'
        }
      });
      return;
    }

    const yearId = Number(req.params.id);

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

      if (!(await yearExists(pool, yearId))) {
        res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: 'Study year not found'
          }
        });
        return;
      }

      const result = await getCoursesByYear(
        pool,
        yearId
      );

      res.status(200).json(result);

    } catch (error) {
      next(error);
    }
  }
);
