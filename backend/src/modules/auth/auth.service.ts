import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { unauthenticated } from '../../errors/AppError.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import { hashPassword } from './password.js';
import { toPublicUser, type PublicUser } from './publicUser.js';
import { signToken } from './token.js';

/**
 * Compared against when the email is unknown, so both login failures do the same bcrypt
 * work and take the same time (DEC-060). Hashed once at load with the configured cost.
 */
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), env.bcryptCost);

export interface AuthResult {
  token: string;
  user: PublicUser;
}

function issue(user: PublicUser): AuthResult {
  return { token: signToken(user.id), user: toPublicUser(user) };
}

/** Creates a USER (never another role, DEC-002) and logs them in (DEC-025). */
export async function register(input: RegisterInput): Promise<AuthResult> {
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: 'USER',
    },
  });
  return issue(user);
}

/** Unknown email and wrong password are indistinguishable: same status, body and work (BR-19). */
export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const matches = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) throw unauthenticated('Invalid email or password.');
  return issue(user);
}
