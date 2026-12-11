import express, { type Express } from 'express';

export interface AppOptions {
  /** Enables the /api/auth rate limiter; defaults to on outside tests (DEC-063). */
  rateLimit?: boolean;
}

/** Builds the Express app without listening, so Supertest can use it (DEC-063). */
export function createApp(_options: AppOptions = {}): Express {
  const app = express();
  return app;
}
