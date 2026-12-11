import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Event, Prisma, User } from '@prisma/client';
import { env } from '../../src/config/env.js';
import { prisma } from '../../src/db/prisma.js';
import { dbNow } from './db.js';

/** Test-only password; its cost-4 hash is computed once so 20 users cost one hash. */
export const TEST_PASSWORD = 'Test-Password-123';
const TEST_PASSWORD_HASH = bcrypt.hashSync(TEST_PASSWORD, 4);

const HOUR_MS = 3_600_000;

let counter = 0;
const next = (): number => ++counter;

/** Called after each truncate so emails and codes read EVT-1, EVT-2 in failures. */
export function resetFactoryCounters(): void {
  counter = 0;
}

export function createUser(overrides: Partial<Prisma.UserCreateInput> = {}): Promise<User> {
  const n = next();
  return prisma.user.create({
    data: {
      name: `User ${n}`,
      email: `user-${n}@example.test`,
      passwordHash: TEST_PASSWORD_HASH,
      role: 'USER',
      ...overrides,
    },
  });
}

export function createAdmin(overrides: Partial<Prisma.UserCreateInput> = {}): Promise<User> {
  return createUser({ role: 'ADMIN', ...overrides });
}

/** Signs a token exactly as the app does: `{ sub }`, HS256, 24 h (DEC-009). */
export function tokenFor(user: Pick<User, 'id'>): string {
  return jwt.sign({ sub: user.id }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '24h' });
}

export function authHeader(user: Pick<User, 'id'>): { Authorization: string } {
  return { Authorization: `Bearer ${tokenFor(user)}` };
}

/** A valid POST /api/events body; startsAt is DB now + 1 h. */
export async function buildEventInput(overrides: Record<string, unknown> = {}) {
  const n = next();
  const startsAt = new Date((await dbNow()).getTime() + HOUR_MS);
  return {
    code: `EVT-${n}`,
    name: `Event ${n}`,
    venue: 'Main Hall',
    category: 'CONCERT',
    startsAt: startsAt.toISOString(),
    ticketPriceCents: 50_000,
    capacity: 10,
    ...overrides,
  };
}

type EventOverrides = Partial<Prisma.EventCreateInput>;

async function insertEvent(startsAt: Date, overrides: EventOverrides): Promise<Event> {
  const n = next();
  const capacity = overrides.capacity ?? 10;
  return prisma.event.create({
    data: {
      code: `EVT-${n}`,
      name: `Event ${n}`,
      venue: 'Main Hall',
      category: 'CONCERT',
      startsAt,
      ticketPriceCents: 50_000,
      capacity,
      seatsAvailable: capacity,
      ...overrides,
    },
  });
}

/** Upcoming event (DB now + 1 h), inserted through Prisma with seatsAvailable = capacity. */
export async function createUpcomingEvent(overrides: EventOverrides = {}): Promise<Event> {
  return insertEvent(new Date((await dbNow()).getTime() + HOUR_MS), overrides);
}

/** Started event (DB now - 60 s); the API refuses past dates, so it goes through Prisma. */
export async function insertStartedEvent(overrides: EventOverrides = {}): Promise<Event> {
  return insertEvent(new Date((await dbNow()).getTime() - 60_000), overrides);
}

/** Soft-deleted upcoming event (DEC-014). */
export async function insertDeletedEvent(overrides: EventOverrides = {}): Promise<Event> {
  const now = await dbNow();
  return insertEvent(new Date(now.getTime() + HOUR_MS), { deletedAt: now, ...overrides });
}
