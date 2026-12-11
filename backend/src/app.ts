import express, { type Express } from 'express';
import { prisma } from './db/prisma.js';

export interface AppOptions {
  /** Enables the /api/auth rate limiter; defaults to on outside tests (DEC-063). */
  rateLimit?: boolean;
}

/** Builds the Express app without listening, so Supertest can use it (DEC-063). */
export function createApp(_options: AppOptions = {}): Express {
  const app = express();

  // Public liveness and database readiness check; never rate-limited (DEC-026).
  app.get('/api/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ok' });
  });

  return app;
}
