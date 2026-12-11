import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

const ALGORITHM = 'HS256';

/** Payload is only `{ sub }`; the role is read from the database per request (DEC-009, DEC-029). */
export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, { algorithm: ALGORITHM, expiresIn: '24h' });
}
