import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { User } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { errorOf } from './helpers/expectError.js';
import { authHeader, createUpcomingEvent, createUser } from './helpers/factories.js';
import { expectInventoryInvariant } from './helpers/invariant.js';

const ITERATIONS = 5; // fresh event each time (DEC-045)

function outcome(res: request.Response): string {
  return res.status < 300 ? String(res.status) : `${res.status} ${errorOf(res).code}`;
}

function countOf(outcomes: string[], value: string): number {
  return outcomes.filter((item) => item === value).length;
}

async function book(user: User, eventId: string, tickets: number): Promise<string> {
  const res = await request(createApp())
    .post(`/api/events/${eventId}/book`)
    .set(authHeader(user))
    .send({ tickets })
    .expect(201);
  return (res.body as { id: string }).id;
}

describe('concurrency: cancellation (BR-05, DEC-018, DEC-056)', () => {
  it.each([2, 10])(
    'TC-CONC-CAN-01: %i parallel cancels of one booking restore seats exactly once',
    async (parallel) => {
      for (let i = 0; i < ITERATIONS; i++) {
        const alice = await createUser();
        const event = await createUpcomingEvent({ capacity: 5 });
        const bookingId = await book(alice, event.id, 2);
        const app = createApp();

        const outcomes = (
          await Promise.all(
            Array.from({ length: parallel }, () =>
              request(app).post(`/api/bookings/${bookingId}/cancel`).set(authHeader(alice)),
            ),
          )
        ).map(outcome);

        expect(countOf(outcomes, '200'), outcomes.join(', ')).toBe(1);
        expect(countOf(outcomes, '409 ALREADY_CANCELLED'), outcomes.join(', ')).toBe(parallel - 1);
        const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
        expect(row.seatsAvailable).toBe(5);
        const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
        expect(booking.status).toBe('CANCELLED');
        await expectInventoryInvariant(event.id);
      }
    },
    60_000,
  );

  it('a cancel racing bookings for the last seats keeps the invariant', async () => {
    for (let i = 0; i < ITERATIONS; i++) {
      const alice = await createUser();
      const others = await Promise.all(Array.from({ length: 5 }, () => createUser()));
      const event = await createUpcomingEvent({ capacity: 3 });
      const bookingId = await book(alice, event.id, 2); // 1 seat left
      const app = createApp();

      const [cancelOutcome, ...bookOutcomes] = (
        await Promise.all([
          request(app).post(`/api/bookings/${bookingId}/cancel`).set(authHeader(alice)),
          ...others.map((user) =>
            request(app)
              .post(`/api/events/${event.id}/book`)
              .set(authHeader(user))
              .send({ tickets: 1 }),
          ),
        ])
      ).map(outcome);

      expect(cancelOutcome).toBe('200');
      for (const value of bookOutcomes) expect(['201', '409 INSUFFICIENT_SEATS']).toContain(value);
      const booked = countOf(bookOutcomes, '201');
      expect(booked).toBeGreaterThanOrEqual(1);
      expect(booked).toBeLessThanOrEqual(3);
      const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(row.seatsAvailable).toBe(3 - booked);
      await expectInventoryInvariant(event.id);
    }
  }, 60_000);
});
