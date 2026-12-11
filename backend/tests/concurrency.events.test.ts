import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { User } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { errorOf } from './helpers/expectError.js';
import { authHeader, createAdmin, createUpcomingEvent, createUser } from './helpers/factories.js';
import { expectInventoryInvariant } from './helpers/invariant.js';

const ITERATIONS = 5; // fresh event each time, to catch rare interleavings (DEC-045)

function outcome(res: request.Response): string {
  return res.status < 300 ? String(res.status) : `${res.status} ${errorOf(res).code}`;
}

function countOf(outcomes: string[], value: string): number {
  return outcomes.filter((item) => item === value).length;
}

async function createUsers(count: number): Promise<User[]> {
  return Promise.all(Array.from({ length: count }, () => createUser()));
}

function bookOne(app: ReturnType<typeof createApp>, user: User, eventId: string) {
  return request(app)
    .post(`/api/events/${eventId}/book`)
    .set(authHeader(user))
    .send({ tickets: 1 });
}

describe('concurrency: add seats racing bookings (BR-10, BR-12, DEC-012)', () => {
  it('TC-CONC-ADM-01: ten add-seats and ten bookings interleave safely', async () => {
    for (let i = 0; i < ITERATIONS; i++) {
      const admin = await createAdmin();
      const users = await createUsers(10);
      const event = await createUpcomingEvent({ capacity: 5 });
      const app = createApp();

      const responses = await Promise.all([
        ...Array.from({ length: 10 }, () =>
          request(app)
            .post(`/api/events/${event.id}/add-seats`)
            .set(authHeader(admin))
            .send({ seats: 1 }),
        ),
        ...users.map((user) => bookOne(app, user, event.id)),
      ]);
      const addOutcomes = responses.slice(0, 10).map(outcome);
      const bookOutcomes = responses.slice(10).map(outcome);

      expect(countOf(addOutcomes, '200'), addOutcomes.join(', ')).toBe(10);
      for (const value of bookOutcomes) expect(['201', '409 INSUFFICIENT_SEATS']).toContain(value);
      const booked = countOf(bookOutcomes, '201');
      expect(booked).toBeGreaterThanOrEqual(5);
      expect(booked).toBeLessThanOrEqual(10);
      const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(row.capacity).toBe(15);
      expect(row.seatsAvailable).toBe(15 - booked);
      await expectInventoryInvariant(event.id);
    }
  }, 60_000);
});

describe('concurrency: delete racing bookings (BR-13, DEC-056)', () => {
  it('TC-CONC-EVT-01: a DELETE racing ten bookings leaves no confirmed bookings', async () => {
    for (let i = 0; i < ITERATIONS; i++) {
      const admin = await createAdmin();
      const users = await createUsers(10);
      const event = await createUpcomingEvent({ capacity: 20 });
      const app = createApp();

      const [deleteOutcome, ...bookOutcomes] = (
        await Promise.all([
          request(app).delete(`/api/events/${event.id}`).set(authHeader(admin)),
          ...users.map((user) => bookOne(app, user, event.id)),
        ])
      ).map(outcome);

      expect(deleteOutcome).toBe('204');
      for (const value of bookOutcomes) expect(['201', '404 NOT_FOUND']).toContain(value);
      expect(
        await prisma.booking.count({ where: { eventId: event.id, status: 'CONFIRMED' } }),
      ).toBe(0);
      await expectInventoryInvariant(event.id);
    }
  }, 60_000);
});
