import bcrypt from 'bcryptjs';
import { prisma } from '../../db/prisma.js';
import { unauthenticated } from '../../errors/AppError.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import { hashPassword } from './password.js';
import { toPublicUser, type PublicUser } from './publicUser.js';
import { signToken } from './token.js';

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

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw unauthenticated('Invalid email or password.');
  }
  return issue(user);
}
