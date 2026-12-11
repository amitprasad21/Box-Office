import { pathToFileURL } from 'node:url';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { hashPassword, passwordSchema } from '../src/modules/auth/password.js';
import {
  DEMO_EVENTS,
  PAST_EVENT,
  SOLD_OUT_BOOKING_TICKETS,
  SOLD_OUT_EVENT,
  type DemoEvent,
} from './demo-events.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SeedEnv {
  ADMIN_EMAIL?: string | undefined;
  ADMIN_PASSWORD?: string | undefined;
}

type Log = (message: string) => void;

const adminSchema = z.object({
  ADMIN_EMAIL: z
    .string({ error: 'is required' })
    .trim()
    .min(1, { error: 'is required' })
    .max(254, { error: 'must be at most 254 characters' })
    .pipe(z.email({ error: 'must be a valid email address' }))
    .transform((email) => email.toLowerCase()),
  ADMIN_PASSWORD: z
    .string({ error: 'is required' })
    .min(1, { error: 'is required' })
    .pipe(passwordSchema),
});

/** Validates before any write; messages name the variable, never its value (DEC-031, DEC-032). */
function parseAdmin(env: SeedEnv) {
  const result = adminSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`);
    throw new Error(`Seed refused: ${problems.join('; ')}`);
  }
  return { email: result.data.ADMIN_EMAIL, password: result.data.ADMIN_PASSWORD };
}

/** Seeds the admin from the environment. Safe to run more than once. */
export async function runSeed(prisma: PrismaClient, env: SeedEnv, log: Log = console.log) {
  const { email, password } = parseAdmin(env);
  const passwordHash = await hashPassword(password);

  const admin = await prisma.user.upsert({
    where: { email },
    create: { name: 'Box Office Admin', email, passwordHash, role: 'ADMIN' },
    update: { role: 'ADMIN', passwordHash },
  });
  log(`Seeded admin ${admin.email}`);

  const runAt = Date.now();
  const toCreateInput = ({ startsInDays, ...event }: DemoEvent) => ({
    ...event,
    startsAt: new Date(runAt + startsInDays * DAY_MS),
    seatsAvailable: event.capacity,
  });

  // update: {} so a re-run never resets seat counts or overwrites admin edits (BR-01).
  // The past event is written through Prisma on purpose: the API only accepts future dates.
  for (const event of [...DEMO_EVENTS, PAST_EVENT]) {
    await prisma.event.upsert({
      where: { code: event.code },
      create: toCreateInput(event),
      update: {},
    });
  }

  // Sold out through real admin bookings so seatsAvailable = capacity - confirmed tickets.
  if (!(await prisma.event.findUnique({ where: { code: SOLD_OUT_EVENT.code } }))) {
    const price = SOLD_OUT_EVENT.ticketPriceCents;
    await prisma.event.create({
      data: {
        ...toCreateInput(SOLD_OUT_EVENT),
        seatsAvailable: 0,
        bookings: {
          create: SOLD_OUT_BOOKING_TICKETS.map((tickets) => ({
            user: { connect: { id: admin.id } },
            tickets,
            unitPriceCents: price,
            totalPriceCents: BigInt(price * tickets),
            status: 'CONFIRMED' as const,
          })),
        },
      },
    });
  }

  log(`Seeded ${DEMO_EVENTS.length + 2} demo events`);
  return { admin };
}

// Run only when executed as the Prisma seed command, not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { env } = await import('../src/config/env.js');
    const { prisma } = await import('../src/db/prisma.js');
    try {
      await runSeed(prisma, env);
    } finally {
      await prisma.$disconnect();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
