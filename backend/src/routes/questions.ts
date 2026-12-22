import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { ApiError } from '../../../shared/api-types.ts';
import { pool } from '../db/pool.ts';
import {
  LearningRepository, type PublicQuestion, type AnswerResult,
} from '../repositories/learning.repository.ts';
import { isValidId } from '../utils/validation.ts';

function unavailable(res: Response): void {
  res.status(503).json({ error: {
    code: 'SERVICE_UNAVAILABLE', message: 'Question service unavailable',
  } });
}

function databaseError(error: unknown, res: Response, next: NextFunction): void {
  // During Sprint 2 integration, the DB migration may not be installed yet.
  const code = (error as { code?: string } | null)?.code;
  if (code === '42P01' || code === '42703' || code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' || code?.startsWith('08')) {
    unavailable(res);
    return;
  }
  next(error);
}

export function createQuestionsRouter(repository: LearningRepository | null): Router {
  const router = Router();

  router.get<{ id: string }, PublicQuestion[] | ApiError>(
    '/courses/:id/questions', async (req, res, next) => {
      if (!isValidId(req.params.id)) {
        res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid course ID' } });
        return;
      }
      if (!repository) { unavailable(res); return; }
      try {
        const courseId = Number(req.params.id);
        if (!await repository.courseExists(courseId)) {
          res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course not found' } });
          return;
        }
        res.json(await repository.getPublicQuestions(courseId));
      } catch (error) {
        databaseError(error, res, next);
      }
    }
  );

  router.post<{ id: string }, AnswerResult | ApiError>(
    '/questions/:id/answer', async (req: Request<{ id: string }>, res, next) => {
      if (!isValidId(req.params.id)) {
        res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid question ID' } });
        return;
      }
      if (!req.is('application/json')) {
        res.status(415).json({ error: {
          code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Expected application/json',
        } });
        return;
      }
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body) ||
          Object.keys(body).length !== 1 ||
          !Number.isInteger(body.selectedOptionIndex) ||
          body.selectedOptionIndex < 0 || body.selectedOptionIndex > 3) {
        res.status(400).json({ error: {
          code: 'INVALID_ANSWER', message: 'selectedOptionIndex must be an integer from 0 to 3',
        } });
        return;
      }
      if (!repository) { unavailable(res); return; }
      try {
        const answer = await repository.checkPublicAnswer(Number(req.params.id), body.selectedOptionIndex);
        if (!answer) {
          res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Question not found' } });
          return;
        }
        res.json(answer);
      } catch (error) {
        databaseError(error, res, next);
      }
    }
  );
  return router;
}

export const questions = createQuestionsRouter(pool ? new LearningRepository(pool) : null);
