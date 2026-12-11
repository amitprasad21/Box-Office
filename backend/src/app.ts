import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import type { Logger } from 'pino';
import { logger as defaultLogger } from './lib/logger.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAuthRateLimiter } from './middleware/rateLimit.js';
import { createRequestLogger } from './middleware/requestLogger.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { bookingsRouter } from './modules/bookings/bookings.routes.js';
import { eventsRouter } from './modules/events/events.routes.js';

export interface AppOptions {
  /** Enables the /api/auth rate limiter; defaults to on outside tests (DEC-063). */
  rateLimit?: boolean;
  /** Base logger; defaults to the process logger (silent in tests). Tests inject a capturing one. */
  logger?: Logger;
}

/** Builds the Express app without listening, so Supertest can use it (DEC-063). */
export function createApp(options: AppOptions = {}): Express {
  const app = express();
  const logger = options.logger ?? defaultLogger;

  // Behind a proxy (Render) the limiter must key on the real client IP (DEC-060).
  if (env.TRUST_PROXY !== false) app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet()); // 1. security headers; also removes x-powered-by (SEC-10)
  // 2. Exact-match allowlist: other origins get no allow-origin header (SEC-09).
  app.use(cors({ origin: [env.FRONTEND_ORIGIN] }));
  app.use(express.json({ limit: '100kb' })); // 3. malformed or oversized → 400 (DEC-058)
  app.use(createRequestLogger(logger)); // 4. req.log, one redacted line per request (DEC-047)

  // 5. Only the auth routes are rate-limited (DEC-030).
  if (options.rateLimit ?? env.rateLimitEnabled) app.use('/api/auth', createAuthRateLimiter());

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
  app.use('/api/events', eventsRouter);
  app.use('/api', bookingsRouter);

  app.use(notFoundHandler); // 7. unmatched route or method → 404 envelope
  app.use(createErrorHandler(logger)); // 8. every error → envelope, 500 stacks logged

  return app;
}
