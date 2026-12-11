import express, { type Express } from 'express';
import { prisma } from './db/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';

export interface AppOptions {
  /** Enables the /api/auth rate limiter; defaults to on outside tests (DEC-063). */
  rateLimit?: boolean;
}

/** Builds the Express app without listening, so Supertest can use it (DEC-063). */
export function createApp(_options: AppOptions = {}): Express {
  const app = express();

  app.use(express.json({ limit: '100kb' })); // 3. malformed or oversized → 400 (DEC-058)

  // Public liveness and database readiness check; never rate-limited (DEC-026).
  // A failed query is reported as 503 with its own body, not the error envelope (DEC-058).
  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  app.use('/api/auth', authRouter);

  app.use(notFoundHandler); // 7. unmatched route or method → 404 envelope
  app.use(errorHandler); // 8. every error → envelope

  return app;
}
