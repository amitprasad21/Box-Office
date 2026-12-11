import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Event, User } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { authHeader, createAdmin, createUpcomingEvent, createUser } from './helpers/factories.js';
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
