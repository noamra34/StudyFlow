
import express from 'express';
import type { ErrorRequestHandler } from 'express';
import cors from 'cors';

import { health } from './routes/health.ts';
import { degrees } from './routes/degrees.ts';
import { years } from './routes/years.ts';
import { courses } from './routes/courses.ts';
import { materials } from './routes/materials.ts';
import { questions } from './routes/questions.ts';

const app = express();

const port = Number(process.env.PORT ?? 3000);

const frontendUrl =
  process.env.FRONTEND_URL ?? 'http://localhost:5173';

app.use(cors({
  origin: frontendUrl
}));

app.use(express.json());

// API routes
app.use('/api', health);
app.use('/api', degrees);
app.use('/api', years);
app.use('/api', courses);
app.use('/api', materials);
app.use('/api', questions);

// Unknown route
app.use((_req, res) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Route not found'
    }
  });
});

// Global error handler
const errorHandler: ErrorRequestHandler =
  (error, _req, res, next) => {

    if (res.headersSent) {
      next(error);
      return;
    }

    if (error?.type === 'entity.parse.failed') {
      res.status(400).json({ error: {
        code: 'INVALID_REQUEST', message: 'Invalid JSON request body'
      } });
      return;
    }
    if (error?.type === 'entity.too.large') {
      res.status(413).json({ error: {
        code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large'
      } });
      return;
    }

    console.error(error);

    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error'
      }
    });
  };

app.use(errorHandler);

app.listen(port, () => {
  console.log(`StudyFlow API http://localhost:${port}`);
});
