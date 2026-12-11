import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

const ALGORITHM = 'HS256';

/** Payload is only `{ sub }`; the role is read from the database per request (DEC-009, DEC-029). */
export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, { algorithm: ALGORITHM, expiresIn: '24h' });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Returns the user id of a valid, unexpired HS256 token, or null. Any other algorithm
 * (including "none"), a bad signature, expiry or a missing/non-UUID sub gives null.
 */
export function verifyToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITHM] });
    // A signed token without exp would never expire (SEC-07).
    if (typeof payload !== 'object' || typeof payload.exp !== 'number') return null;
    if (typeof payload.sub !== 'string') return null;
    return UUID.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}
