import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../../config/env.js';

// Password policy and hashing shared by register (T-P1.3/1.4) and the seed (T-P0.9).

export const PASSWORD_MIN_BYTES = 8;
/** bcrypt only reads the first 72 bytes; counting bytes means nothing is silently ignored. */
export const PASSWORD_MAX_BYTES = 72;

/** Password rule at registration: 8-72 UTF-8 bytes, never trimmed (DEC-022, DEC-058). */
export const passwordSchema = z.string().refine(
  (value) => {
    const bytes = Buffer.byteLength(value, 'utf8');
    return bytes >= PASSWORD_MIN_BYTES && bytes <= PASSWORD_MAX_BYTES;
  },
  { error: `must be ${PASSWORD_MIN_BYTES}-${PASSWORD_MAX_BYTES} bytes` },
);

/** Hashes with the environment's cost: 12, or 4 in tests (DEC-028, DEC-060). */
export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, env.bcryptCost);
}
