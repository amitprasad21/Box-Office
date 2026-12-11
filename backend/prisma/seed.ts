import { pathToFileURL } from 'node:url';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { hashPassword, passwordSchema } from '../src/modules/auth/password.js';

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

  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const at = (days: number) => new Date(now + days * day);

  const events = [
    {
      code: 'DEMO-JAZZ',
      name: 'Midnight Jazz Session',
      venue: 'Blue Note Hall, Mumbai',
      category: 'CONCERT',
      startsAt: at(5),
      ticketPriceCents: 150_000,
      capacity: 120,
      description: 'An evening of modern jazz with a five-piece band.',
      imageUrl: 'https://picsum.photos/seed/box-office-jazz/800/450',
    },
    {
      code: 'DEMO-ROCK',
      name: 'Indie Rock Night',
      venue: 'Phoenix Arena, Bengaluru',
      category: 'CONCERT',
      startsAt: at(12),
      ticketPriceCents: 99_900,
      capacity: 300,
      description: null,
      imageUrl: null,
    },
    {
      code: 'DEMO-DEVCONF',
      name: 'Frontend Futures Conference',
      venue: 'Convention Centre, Pune',
      category: 'CONFERENCE',
      startsAt: at(20),
      ticketPriceCents: 450_000,
      capacity: 200,
      description: 'Talks on web platform features, accessibility and performance.',
      imageUrl: 'https://picsum.photos/seed/box-office-conf/800/450',
    },
    {
      code: 'DEMO-CRICKET',
      name: 'City Cricket Final',
      venue: 'Wankhede Stadium, Mumbai',
      category: 'SPORTS',
      startsAt: at(9),
      ticketPriceCents: 75_000,
      capacity: 500,
      description: 'The final of the inter-city T20 league.',
      imageUrl: null,
    },
    {
      code: 'DEMO-HAMLET',
      name: 'Hamlet',
      venue: 'Prithvi Theatre, Mumbai',
      category: 'THEATRE',
      startsAt: at(15),
      ticketPriceCents: 60_000,
      capacity: 80,
      description: null,
      imageUrl: 'https://picsum.photos/seed/box-office-hamlet/800/450',
    },
    {
      code: 'DEMO-STANDUP',
      name: 'Stand-up Saturday',
      venue: 'The Laugh Club, Delhi',
      category: 'COMEDY',
      startsAt: at(3),
      ticketPriceCents: 49_900,
      capacity: 60,
      description: 'Four comics, one mic, no topic off limits.',
      imageUrl: null,
    },
    {
      code: 'DEMO-MEETUP',
      name: 'Open Source Meetup',
      venue: 'Community Hub, Hyderabad',
      category: 'OTHER',
      startsAt: at(7),
      ticketPriceCents: 0,
      capacity: 40,
      description: 'Free entry. Lightning talks and pairing on first contributions.',
      imageUrl: null,
    },
    {
      code: 'DEMO-MARATHON',
      name: 'Sunrise Half Marathon',
      venue: 'Marine Drive, Mumbai',
      category: 'SPORTS',
      startsAt: at(30),
      ticketPriceCents: 120_000,
      capacity: 1000,
      description: null,
      imageUrl: 'https://picsum.photos/seed/box-office-run/800/450',
    },
  ] as const;

  for (const event of events) {
    // update: {} so a re-run never resets seat counts or overwrites admin edits (BR-01).
    await prisma.event.upsert({
      where: { code: event.code },
      create: { ...event, seatsAvailable: event.capacity },
      update: {},
    });
  }

  // Sold out through real admin bookings so seatsAvailable = capacity - confirmed tickets.
  const soldOut = {
    code: 'DEMO-SOLDOUT',
    name: 'Acoustic Evening (Sold Out)',
    venue: 'Courtyard Stage, Goa',
    category: 'CONCERT',
    startsAt: at(10),
    ticketPriceCents: 80_000,
    capacity: 6,
    description: 'An intimate unplugged set.',
    imageUrl: null,
  } as const;
  const soldOutTickets = [4, 2];
  if (!(await prisma.event.findUnique({ where: { code: soldOut.code } }))) {
    await prisma.event.create({
      data: {
        ...soldOut,
        seatsAvailable: 0,
        bookings: {
          create: soldOutTickets.map((tickets) => ({
            user: { connect: { id: admin.id } },
            tickets,
            unitPriceCents: soldOut.ticketPriceCents,
            totalPriceCents: BigInt(soldOut.ticketPriceCents * tickets),
            status: 'CONFIRMED' as const,
          })),
        },
      },
    });
  }

  // A past event, written through Prisma on purpose: the API only accepts future dates.
  const past = {
    code: 'DEMO-PAST',
    name: 'Last Season Gala',
    venue: 'Royal Opera House, Mumbai',
    category: 'THEATRE',
    startsAt: at(-3),
    ticketPriceCents: 200_000,
    capacity: 150,
    description: null,
    imageUrl: null,
  } as const;
  await prisma.event.upsert({
    where: { code: past.code },
    create: { ...past, seatsAvailable: past.capacity },
    update: {},
  });

  log(`Seeded ${events.length + 2} demo events`);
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
