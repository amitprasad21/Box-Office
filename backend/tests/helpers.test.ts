import { describe, expect, it } from 'vitest';
import { prisma } from '../src/db/prisma.js';
import { truncateAll } from './helpers/db.js';
import { assertTestDatabaseUrl } from './helpers/guard.js';

describe('test database guard (R12)', () => {
  it('refuses a database whose name does not end in _test', () => {
    expect(() =>
      assertTestDatabaseUrl('postgresql://u:p@localhost:5432/event_booking?schema=public'),
    ).toThrow(/event_booking/);
  });

  it('refuses a missing or malformed DATABASE_URL', () => {
    expect(() => assertTestDatabaseUrl(undefined)).toThrow(/DATABASE_URL/);
    expect(() => assertTestDatabaseUrl('not a url')).toThrow(/DATABASE_URL/);
  });

  it('accepts the test database', () => {
    expect(() =>
      assertTestDatabaseUrl('postgresql://u:p@localhost:5432/event_booking_test?schema=public'),
    ).not.toThrow();
  });

  it('is what this run is connected to', async () => {
    const [row] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
    expect(row?.db).toMatch(/_test$/);
  });
});

describe('truncateAll', () => {
  it('empties users, events and bookings', async () => {
    const user = await prisma.user.create({
      data: { name: 'Smoke', email: 'smoke@example.test', passwordHash: 'x' },
    });
    const event = await prisma.event.create({
      data: {
        code: 'SMOKE-1',
        name: 'Smoke',
        venue: 'Hall',
        category: 'OTHER',
        startsAt: new Date(Date.now() + 3_600_000),
        ticketPriceCents: 0,
        capacity: 5,
        seatsAvailable: 4,
      },
    });
    await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: event.id,
        tickets: 1,
        unitPriceCents: 0,
        totalPriceCents: 0n,
      },
    });

    await truncateAll();

    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.event.count()).toBe(0);
    expect(await prisma.booking.count()).toBe(0);
  });
});
