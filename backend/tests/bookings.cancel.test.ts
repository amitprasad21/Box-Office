import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Event, User } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { detailFields, expectError } from './helpers/expectError.js';
import {
  authHeader,
  createAdmin,
  createUpcomingEvent,
  createUser,
  insertStartedEvent,
} from './helpers/factories.js';
import { expectInventoryInvariant } from './helpers/invariant.js';

interface BookingBody {
  id: string;
  status: string;
  cancelledAt: string | null;
  event: { id: string; isDeleted: boolean };
}

function bookingOf(res: request.Response): BookingBody {
  return res.body as BookingBody;
}

async function book(user: Pick<User, 'id'>, event: Pick<Event, 'id'>, tickets: number) {
  const res = await request(createApp())
    .post(`/api/events/${event.id}/book`)
    .set(authHeader(user))
    .send({ tickets })
    .expect(201);
  return bookingOf(res);
}

function cancel(user: Pick<User, 'id'>, bookingId: string) {
  return request(createApp()).post(`/api/bookings/${bookingId}/cancel`).set(authHeader(user));
}

async function seatsOf(event: Pick<Event, 'id'>): Promise<number> {
  const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
  return row.seatsAvailable;
}

describe('POST /api/bookings/:id/cancel: happy path (REQ-14, BR-05)', () => {
  it('TC-API-CAN-01: the owner cancels, gets the cancelled booking and seats are restored', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(alice, event, 2);
    expect(await seatsOf(event)).toBe(3);

    const res = await cancel(alice, booking.id);

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({
      id: booking.id,
      tickets: 2,
      totalPriceCents: 100_000,
      status: 'CANCELLED',
      event: { id: event.id, isDeleted: false },
    });
    expect(bookingOf(res).cancelledAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(row.status).toBe('CANCELLED');
    expect(row.cancelledAt?.toISOString()).toBe(bookingOf(res).cancelledAt);
    expect(await seatsOf(event)).toBe(5);
    await expectInventoryInvariant(event.id);
  });

  it('My Bookings shows the cancelled booking', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(alice, event, 1);
    await cancel(alice, booking.id).expect(200);

    const res = await request(createApp()).get('/api/bookings/me').set(authHeader(alice));

    expect((res.body as { items: BookingBody[] }).items).toMatchObject([
      { id: booking.id, status: 'CANCELLED' },
    ]);
  });

  it('TC-API-CAN-11: released seats are bookable again', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const event = await createUpcomingEvent({ capacity: 2 });
    const booking = await book(alice, event, 2);

    await cancel(alice, booking.id).expect(200);
    await book(bob, event, 2);

    expect(await seatsOf(event)).toBe(0);
    await expectInventoryInvariant(event.id);
  });

  it('TC-API-CAN-12: no body and {} are accepted', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 10 });
    const b1 = await book(alice, event, 1);
    const b2 = await book(alice, event, 1);

    await cancel(alice, b1.id).expect(200);
    await cancel(alice, b2.id).send({}).expect(200);

    expect(await seatsOf(event)).toBe(10);
  });
});

describe('POST /api/bookings/:id/cancel: check order and ownership (DEC-059)', () => {
  async function expectUnchanged(bookingId: string, event: Pick<Event, 'id'>, seats: number) {
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(row.status).toBe('CONFIRMED');
    expect(row.cancelledAt).toBeNull();
    expect(await seatsOf(event)).toBe(seats);
  }

  it('no token → 401', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(alice, event, 2);

    expectError(
      await request(createApp()).post(`/api/bookings/${booking.id}/cancel`),
      401,
      'UNAUTHENTICATED',
    );
    await expectUnchanged(booking.id, event, 3);
  });

  it('TC-API-CAN-06: a malformed id → 400 [id]; an unknown id → 404', async () => {
    const alice = await createUser();

    const malformed = await cancel(alice, 'not-a-uuid');
    expectError(malformed, 400, 'VALIDATION_ERROR');
    expect(detailFields(malformed)).toEqual(['id']);
    expectError(await cancel(alice, randomUUID()), 404, 'NOT_FOUND');
  });

  it('TC-API-CAN-02: another user → 403 and the booking is unchanged', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(alice, event, 2);

    expectError(await cancel(bob, booking.id), 403, 'FORBIDDEN');
    await expectUnchanged(booking.id, event, 3);
  });

  it('TC-API-CAN-03: an admin cannot cancel a user’s booking', async () => {
    const alice = await createUser();
    const admin = await createAdmin();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(alice, event, 2);

    expectError(await cancel(admin, booking.id), 403, 'FORBIDDEN');
    await expectUnchanged(booking.id, event, 3);
  });

  it('an admin may cancel their own booking', async () => {
    const admin = await createAdmin();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(admin, event, 2);

    await cancel(admin, booking.id).expect(200);
    expect(await seatsOf(event)).toBe(5);
  });

  it('TC-API-CAN-07: ownership comes before state (401, 403, 403, 404)', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    const cancelled = await book(alice, event, 1);
    await cancel(alice, cancelled.id).expect(200);
    const started = await insertStartedEvent({ capacity: 5, seatsAvailable: 4 });
    const onStarted = await prisma.booking.create({
      data: {
        userId: alice.id,
        eventId: started.id,
        tickets: 1,
        unitPriceCents: started.ticketPriceCents,
        totalPriceCents: BigInt(started.ticketPriceCents),
      },
    });

    expectError(
      await request(createApp()).post('/api/bookings/not-a-uuid/cancel'),
      401,
      'UNAUTHENTICATED',
    );
    expectError(await cancel(bob, cancelled.id), 403, 'FORBIDDEN');
    expectError(await cancel(bob, onStarted.id), 403, 'FORBIDDEN');
    expectError(await cancel(bob, randomUUID()), 404, 'NOT_FOUND');
  });

  it('TC-API-CAN-12: a body with any field → 400 naming it, booking unchanged', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 10 });
    const booking = await book(alice, event, 1);

    const res = await cancel(alice, booking.id).send({ reason: 'x' });

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['reason']);
    await expectUnchanged(booking.id, event, 9);
  });
});

describe('POST /api/bookings/:id/cancel: already cancelled (BR-05)', () => {
  it('TC-API-CAN-04: cancelling twice → 409 ALREADY_CANCELLED; seats and cancelledAt keep the first values', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(alice, event, 2);
    const first = await cancel(alice, booking.id).expect(200);

    expectError(await cancel(alice, booking.id), 409, 'ALREADY_CANCELLED');

    const row = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(row.status).toBe('CANCELLED');
    expect(row.cancelledAt?.toISOString()).toBe(bookingOf(first).cancelledAt);
    expect(await seatsOf(event)).toBe(5);
    await expectInventoryInvariant(event.id);
  });

  it('TC-API-CAN-10: cancelled and then started → ALREADY_CANCELLED', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(alice, event, 2);
    await cancel(alice, booking.id).expect(200);
    await prisma.event.update({
      where: { id: event.id },
      data: { startsAt: new Date(Date.now() - 1000) },
    });

    expectError(await cancel(alice, booking.id), 409, 'ALREADY_CANCELLED');
    expect(await seatsOf(event)).toBe(5);
  });

  it('TC-API-CAN-08: a booking cancelled by deleting its upcoming event → ALREADY_CANCELLED', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(alice, event, 2);
    // What DELETE /api/events/:id does to an upcoming event, applied through Prisma (BR-13).
    const now = new Date();
    await prisma.event.update({ where: { id: event.id }, data: { deletedAt: now } });
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED', cancelledAt: now },
    });

    expectError(await cancel(alice, booking.id), 409, 'ALREADY_CANCELLED');
    expect(await seatsOf(event)).toBe(3);
  });
});

describe('POST /api/bookings/:id/cancel: started events (BR-05, DEC-018)', () => {
  it('TC-API-CAN-05: cannot cancel after the event starts; seats unchanged', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 5 });
    const booking = await book(alice, event, 2);
    await prisma.event.update({
      where: { id: event.id },
      data: { startsAt: new Date(Date.now() - 1000) },
    });

    expectError(await cancel(alice, booking.id), 409, 'EVENT_STARTED');

    const row = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(row.status).toBe('CONFIRMED');
    expect(row.cancelledAt).toBeNull();
    expect(await seatsOf(event)).toBe(3);
    await expectInventoryInvariant(event.id);
  });

  it('TC-API-CAN-09: a confirmed booking of an event deleted after it started → EVENT_STARTED', async () => {
    const alice = await createUser();
    const event = await insertStartedEvent({ capacity: 5, seatsAvailable: 4 });
    const booking = await prisma.booking.create({
      data: {
        userId: alice.id,
        eventId: event.id,
        tickets: 1,
        unitPriceCents: event.ticketPriceCents,
        totalPriceCents: BigInt(event.ticketPriceCents),
      },
    });
    // Deleting a started event keeps its bookings CONFIRMED (DEC-057).
    await prisma.event.update({ where: { id: event.id }, data: { deletedAt: new Date() } });

    expectError(await cancel(alice, booking.id), 409, 'EVENT_STARTED');

    const row = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(row.status).toBe('CONFIRMED');
    expect(await seatsOf(event)).toBe(4);
  });
});
