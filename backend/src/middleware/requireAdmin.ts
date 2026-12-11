import type { RequestHandler } from 'express';
import { forbidden, unauthenticated } from '../errors/AppError.js';

/**
 * Mount after authenticate: authenticate → requireAdmin → validate (401 → 403 → 400).
 * req.user.role is the role stored in the database now, never a token claim (DEC-029).
 */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(unauthenticated());
  if (req.user.role !== 'ADMIN') return next(forbidden());
  next();
};
