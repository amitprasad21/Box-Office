import type { PublicUser } from '../modules/auth/publicUser.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by authenticate from the database row, never from token claims (DEC-029). */
      user?: PublicUser;
    }
  }
}

export {};
