
import { Router } from 'express';

import type {
  Summary,
  ApiError
} from '../../../shared/api-types.ts';

import { pool } from '../db/pool.ts';

import {
  courseExists
} from '../repositories/catalog.repository.ts';

import {
  getSummariesByCourse
} from '../repositories/materials.repository.ts';

import { isValidId } from '../utils/validation.ts';

export const courses = Router();

courses.get<{ id: string }, Summary[] | ApiError>(
  '/courses/:id/summaries',
  async (req, res, next) => {

    if (!isValidId(req.params.id)) {
      res.status(400).json({
        error: {
          code: 'INVALID_ID',
          message: 'Invalid course ID'
        }
      });
      return;
    }

    const courseId = Number(req.params.id);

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

      if (!(await courseExists(pool, courseId))) {
        res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: 'Course not found'
          }
        });
        return;
      }

      const summaries = await getSummariesByCourse(
        pool,
        courseId
      );

      res.status(200).json(summaries);

    } catch (error) {
      next(error);
    }
  }
);
