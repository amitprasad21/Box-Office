import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import type { RegisterInput } from './auth.schemas.js';
import { hashPassword } from './password.js';

/** Creates a USER (never another role, DEC-002) and logs them in (DEC-025). */
export async function register(input: RegisterInput) {
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: 'USER',
    },
  });
  const token = jwt.sign({ sub: user.id }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '24h',
  });
  return {
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
}
