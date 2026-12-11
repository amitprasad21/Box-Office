import type { Role, User } from '@prisma/client';

/** The only user shape the API returns or attaches to req.user; never passwordHash (SEC-01). */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export function toPublicUser(user: Pick<User, 'id' | 'name' | 'email' | 'role'>): PublicUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
