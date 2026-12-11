import type { RequestHandler } from 'express';
import { prisma } from '../db/prisma.js';
import { unauthenticated } from '../errors/AppError.js';
import { verifyToken } from '../modules/auth/token.js';

const BEARER = /^Bearer (\S+)$/;

/**
 * Bearer token → req.user loaded from the database, or 401 UNAUTHENTICATED (DEC-009).
 * The row is read on every request, so a deleted user is rejected and later checks use
 * the role stored now, never a token claim (BR-27, DEC-029). passwordHash is not selected.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const match = BEARER.exec(req.headers.authorization ?? '');
  const userId = match?.[1] ? verifyToken(match[1]) : null;
  if (!userId) return next(unauthenticated());

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!user) return next(unauthenticated());

  req.user = user;
  next();
};
