import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { User } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { errorOf } from './helpers/expectError.js';
import { authHeader, createUpcomingEvent, createUser } from './helpers/factories.js';
import { expectInventoryInvariant } from './helpers/invariant.js';

const ITERATIONS = 5; // fresh event each time, to catch rare interleavings (DEC-045)

async function createUsers(count: number): Promise<User[]> {
  return Promise.all(Array.from({ length: count }, () => createUser()));
}

/** Sends one booking per user at once; contention happens in Postgres (DEC-043). */
async function bookInParallel(users: User[], eventId: string, tickets: number) {
  const app = createApp();
  const responses = await Promise.all(
    users.map((user) =>
      request(app).post(`/api/events/${eventId}/book`).set(authHeader(user)).send({ tickets }),
    ),
  );
  return responses.map((res) =>
    res.status === 201 ? '201' : `${res.status} ${errorOf(res).code}`,
  );
}

function countOf(outcomes: string[], outcome: string): number {
  return outcomes.filter((value) => value === outcome).length;
}

describe('concurrency: booking the last seats (REQ-11, BR-02, DEC-008)', () => {
  it('TC-CONC-BOOK-01: twenty parallel single-ticket bookings never oversell five seats', async () => {
    for (let i = 0; i < ITERATIONS; i++) {
      const users = await createUsers(20);
      const event = await createUpcomingEvent({ capacity: 5 });

      const outcomes = await bookInParallel(users, event.id, 1);

      expect(countOf(outcomes, '201'), outcomes.join(', ')).toBe(5);
      expect(countOf(outcomes, '409 INSUFFICIENT_SEATS'), outcomes.join(', ')).toBe(15);
      const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(row.seatsAvailable).toBe(0);
      const confirmed = await prisma.booking.aggregate({
        where: { eventId: event.id, status: 'CONFIRMED' },
        _count: true,
        _sum: { tickets: true },
      });
      expect(confirmed._count).toBe(5);
      expect(confirmed._sum.tickets).toBe(5);
      await expectInventoryInvariant(event.id);
    }
  }, 60_000);

  it('TC-CONC-BOOK-02: ten parallel two-ticket bookings against five seats', async () => {
    for (let i = 0; i < ITERATIONS; i++) {
      const users = await createUsers(10);
      const event = await createUpcomingEvent({ capacity: 5 });

      const outcomes = await bookInParallel(users, event.id, 2);

      expect(countOf(outcomes, '201'), outcomes.join(', ')).toBe(2);
      expect(countOf(outcomes, '409 INSUFFICIENT_SEATS'), outcomes.join(', ')).toBe(8);
      const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(row.seatsAvailable).toBe(1);
      await expectInventoryInvariant(event.id);
    }
  }, 60_000);
});
