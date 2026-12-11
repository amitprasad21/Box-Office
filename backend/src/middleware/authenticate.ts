import type { RequestHandler } from 'express';
import { unauthenticated } from '../errors/AppError.js';
import { verifyToken } from '../modules/auth/token.js';

const BEARER = /^Bearer (\S+)$/;

/** Bearer token → req.user, or 401 UNAUTHENTICATED (DEC-009). */
export const authenticate: RequestHandler = (req, _res, next) => {
  const match = BEARER.exec(req.headers.authorization ?? '');
  const userId = match?.[1] ? verifyToken(match[1]) : null;
  if (!userId) return next(unauthenticated());
  req.user = { id: userId } as typeof req.user;
  next();
};
