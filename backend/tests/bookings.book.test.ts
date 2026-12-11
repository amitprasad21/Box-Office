import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Event, User } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { bookTickets } from '../src/modules/bookings/bookings.service.js';
import { detailFields, expectError } from './helpers/expectError.js';
import {
  authHeader,
  createAdmin,
  createUpcomingEvent,
  createUser,
  insertDeletedEvent,
  insertStartedEvent,
} from './helpers/factories.js';
import { expectInventoryInvariant } from './helpers/invariant.js';

interface BookingBody {
  id: string;
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: number;
  status: string;
  createdAt: string;
  cancelledAt: string | null;
  event: Record<string, unknown>;
}

function book(user: Pick<User, 'id'>, eventId: string, body: unknown) {
  return request(createApp())
    .post(`/api/events/${eventId}/book`)
    .set(authHeader(user))
    .send(body as object);
}

async function seatsOf(event: Pick<Event, 'id'>): Promise<number> {
  const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
  return row.seatsAvailable;
}

describe('POST /api/events/:id/book: happy path (REQ-11, BR-04)', () => {
  it('TC-API-BOOK-01: returns 201 with frozen price, total as a number and the event summary', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({ capacity: 10, ticketPriceCents: 50_000 });

    const res = await book(user, event.id, { tickets: 3 });

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const body = res.body as BookingBody;
    expect(Object.keys(body).sort()).toEqual(
      [
        'cancelledAt',
        'createdAt',
        'event',
        'id',
        'status',
        'tickets',
        'totalPriceCents',
        'unitPriceCents',
      ].sort(),
    );
    expect(body).toMatchObject({
      tickets: 3,
      unitPriceCents: 50_000,
      totalPriceCents: 150_000,
      status: 'CONFIRMED',
      cancelledAt: null,
    });
    expect(typeof body.totalPriceCents).toBe('number');
    expect(body.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(body.event).toEqual({
      id: event.id,
      code: event.code,
      name: event.name,
      venue: event.venue,
      startsAt: event.startsAt.toISOString(),
      isDeleted: false,
    });

    const row = await prisma.booking.findUniqueOrThrow({ where: { id: body.id } });
    expect(row.userId).toBe(user.id);
    expect(row.totalPriceCents).toBe(150_000n);
  });

  it('decrements the event seats by the ticket count and keeps the invariant', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({ capacity: 10 });

    await book(user, event.id, { tickets: 3 }).expect(201);

    expect(await seatsOf(event)).toBe(7);
    await expectInventoryInvariant(event.id);
  });

  it('TC-API-BOOK-10: an admin may book (BR-23)', async () => {
    const admin = await createAdmin();
    const event = await createUpcomingEvent({ capacity: 5 });

    await book(admin, event.id, { tickets: 1 }).expect(201);

    expect(await seatsOf(event)).toBe(4);
  });

  it('TC-API-BOOK-11: the same user booking twice creates two bookings (BR-24)', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({ capacity: 10 });

    await book(user, event.id, { tickets: 2 }).expect(201);
    await book(user, event.id, { tickets: 3 }).expect(201);

    expect(await prisma.booking.count({ where: { eventId: event.id, userId: user.id } })).toBe(2);
    expect(await seatsOf(event)).toBe(5);
    await expectInventoryInvariant(event.id);
  });

  it('TC-API-BOOK-05: booking exactly the remaining seats leaves 0', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });

    await book(user, event.id, { tickets: 5 }).expect(201);

    expect(await seatsOf(event)).toBe(0);
    await expectInventoryInvariant(event.id);
  });

  it('a free event books with totalPriceCents 0', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({ ticketPriceCents: 0 });

    const res = await book(user, event.id, { tickets: 2 }).expect(201);

    expect((res.body as BookingBody).totalPriceCents).toBe(0);
  });
});

describe('POST /api/events/:id/book: validation (BR-02, BR-28)', () => {
  it.each([
    ['0', { tickets: 0 }],
    ['-1', { tickets: -1 }],
    ['1.5', { tickets: 1.5 }],
    ['the string "2"', { tickets: '2' }],
    ['null', { tickets: null }],
    ['true', { tickets: true }],
    ['missing', {}],
    ['100001 (above the schema maximum)', { tickets: 100_001 }],
    ['2147483648 (above INT4)', { tickets: 2_147_483_648 }],
  ])(
    'TC-API-BOOK-02/16: tickets %s → 400 [tickets], seats and bookings unchanged',
    async (_label, body) => {
      const user = await createUser();
      const event = await createUpcomingEvent({ capacity: 5 });

      const res = await book(user, event.id, body);

      expectError(res, 400, 'VALIDATION_ERROR');
      expect(detailFields(res)).toEqual(['tickets']);
      expect(await seatsOf(event)).toBe(5);
      expect(await prisma.booking.count()).toBe(0);
    },
  );

  it('TC-API-BOOK-03: an extra key is rejected and named', async () => {
    const user = await createUser();
    const other = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });

    const res = await book(user, event.id, { tickets: 1, userId: other.id });

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain('userId');
    expect(await seatsOf(event)).toBe(5);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('a malformed event id → 400 [id]', async () => {
    const user = await createUser();

    const res = await book(user, 'abc', { tickets: 1 });

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['id']);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('no token → 401 and seats unchanged', async () => {
    const event = await createUpcomingEvent({ capacity: 5 });

    const res = await request(createApp())
      .post(`/api/events/${event.id}/book`)
      .send({ tickets: 1 });

    expectError(res, 401, 'UNAUTHENTICATED');
    expect(await seatsOf(event)).toBe(5);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('TC-API-BOOK-15: check order is 401 → 400 → validation before existence', async () => {
    const user = await createUser();
    const app = createApp();

    expectError(
      await request(app).post(`/api/events/${randomUUID()}/book`).send({ tickets: 0 }),
      401,
      'UNAUTHENTICATED',
    );
    expectError(await book(user, 'abc', { tickets: 0 }), 400, 'VALIDATION_ERROR');
    expectError(await book(user, randomUUID(), { tickets: 0 }), 400, 'VALIDATION_ERROR');
  });

  it('TC-API-BOOK-16: tickets 100000 is accepted by the schema', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({ capacity: 100_000 });

    await book(user, event.id, { tickets: 100_000 }).expect(201);

    expect(await seatsOf(event)).toBe(0);
  });
});

describe('POST /api/events/:id/book: failure diagnosis (BR-02, BR-03)', () => {
  async function expectNothingBooked(event: Pick<Event, 'id'>, seats: number): Promise<void> {
    expect(await seatsOf(event)).toBe(seats);
    expect(await prisma.booking.count()).toBe(0);
  }

  it('TC-API-BOOK-06: one more than available → 409 INSUFFICIENT_SEATS', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });

    expectError(await book(user, event.id, { tickets: 6 }), 409, 'INSUFFICIENT_SEATS');
    await expectNothingBooked(event, 5);
  });

  it('TC-API-BOOK-06: more tickets than capacity is 409, not 400', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });

    expectError(await book(user, event.id, { tickets: 100_000 }), 409, 'INSUFFICIENT_SEATS');
    await expectNothingBooked(event, 5);
  });

  it('TC-API-BOOK-05: a sold-out event → 409 INSUFFICIENT_SEATS', async () => {
    const user = await createUser();
    const other = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    await book(user, event.id, { tickets: 5 }).expect(201);

    expectError(await book(other, event.id, { tickets: 1 }), 409, 'INSUFFICIENT_SEATS');
    expect(await seatsOf(event)).toBe(0);
    expect(await prisma.booking.count()).toBe(1);
  });

  it('TC-API-BOOK-07: a started event → 409 EVENT_STARTED (BR-03)', async () => {
    const user = await createUser();
    const event = await insertStartedEvent({ capacity: 5 });

    expectError(await book(user, event.id, { tickets: 1 }), 409, 'EVENT_STARTED');
    await expectNothingBooked(event, 5);
  });

  it('TC-API-BOOK-08: started and short of seats → EVENT_STARTED wins', async () => {
    const user = await createUser();
    const event = await insertStartedEvent({ capacity: 5, seatsAvailable: 0 });

    expectError(await book(user, event.id, { tickets: 1 }), 409, 'EVENT_STARTED');
    await expectNothingBooked(event, 0);
  });

  it('TC-API-BOOK-09: an unknown event → 404', async () => {
    const user = await createUser();

    expectError(await book(user, randomUUID(), { tickets: 1 }), 404, 'NOT_FOUND');
    expect(await prisma.booking.count()).toBe(0);
  });

  it('TC-API-BOOK-09: a soft-deleted event → 404', async () => {
    const user = await createUser();
    const event = await insertDeletedEvent({ capacity: 5 });

    expectError(await book(user, event.id, { tickets: 1 }), 404, 'NOT_FOUND');
    await expectNothingBooked(event, 5);
  });
});

describe('bookTickets: rollback after the decrement (BR-02, DEC-008)', () => {
  it('TC-API-BOOK-14: a failed insert rolls back the seat decrement', async () => {
    const event = await createUpcomingEvent({ capacity: 5 });

    // The user does not exist, so the insert fails on the FK after the decrement succeeded.
    await expect(bookTickets(randomUUID(), event.id, 2)).rejects.toThrow();

    expect(await seatsOf(event)).toBe(5);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
    await expectInventoryInvariant(event.id);
  });
});

describe('POST /api/events/:id/book: BIGINT total (BR-04, DEC-055)', () => {
  it('TC-API-BOOK-13: the total at maximum price and capacity does not overflow', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({ capacity: 100_000, ticketPriceCents: 10_000_000 });

    const res = await book(user, event.id, { tickets: 100_000 });

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const body = res.body as BookingBody;
    expect(body.totalPriceCents).toBe(1_000_000_000_000);
    expect(typeof body.totalPriceCents).toBe('number');
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: body.id } });
    expect(row.totalPriceCents).toBe(1_000_000_000_000n);
  });
});
