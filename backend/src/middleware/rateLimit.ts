import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../errors/AppError.js';

/**
 * 10 requests per minute per client IP for /api/auth/* (DEC-030, SEC-03). A new limiter,
 * with its own in-memory store, is built per app. The IP honours Express `trust proxy`.
 */
export function createAuthRateLimiter(): RequestHandler {
  return rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError('RATE_LIMITED', 'Too many requests. Please try again in a minute.'));
    },
  });
}
