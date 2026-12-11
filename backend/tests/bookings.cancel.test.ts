import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Event, User } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { authHeader, createUpcomingEvent, createUser } from './helpers/factories.js';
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
