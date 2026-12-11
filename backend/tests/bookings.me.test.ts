import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Booking, Event, User } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { expectError } from './helpers/expectError.js';
import { authHeader, createAdmin, createUpcomingEvent, createUser } from './helpers/factories.js';

interface BookingItem {
  id: string;
  tickets: number;
  totalPriceCents: number;
  status: string;
  cancelledAt: string | null;
  event: { id: string; name: string; isDeleted: boolean };
}

function listMine(user: Pick<User, 'id'>) {
  return request(createApp()).get('/api/bookings/me').set(authHeader(user));
}

function itemsOf(res: request.Response): BookingItem[] {
  return (res.body as { items: BookingItem[] }).items;
}

/** Inserts a booking row directly, so createdAt and status can be controlled. */
function insertBooking(
  user: Pick<User, 'id'>,
  event: Pick<Event, 'id' | 'ticketPriceCents'>,
  data: Partial<Booking> = {},
): Promise<Booking> {
  const tickets = data.tickets ?? 1;
  return prisma.booking.create({
    data: {
      userId: user.id,
      eventId: event.id,
      tickets,
      unitPriceCents: event.ticketPriceCents,
      totalPriceCents: BigInt(event.ticketPriceCents) * BigInt(tickets),
      ...data,
    },
  });
}

describe('GET /api/bookings/me (REQ-13, BR-25)', () => {
  it('TC-API-MYB-01: returns only the caller’s bookings, never another user’s', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const event = await createUpcomingEvent();
    const a1 = await insertBooking(alice, event);
    const a2 = await insertBooking(alice, event);
    const b1 = await insertBooking(bob, event);

    const aliceRes = await listMine(alice);
    const bobRes = await listMine(bob);

    expect(aliceRes.status).toBe(200);
    expect(
      itemsOf(aliceRes)
        .map((item) => item.id)
        .sort(),
    ).toEqual([a1.id, a2.id].sort());
    expect(itemsOf(bobRes).map((item) => item.id)).toEqual([b1.id]);
    for (const item of itemsOf(aliceRes)) {
      expect(item).not.toHaveProperty('userId');
      expect(item.event).not.toHaveProperty('deletedAt');
    }
  });

  it('TC-API-MYB-02: newest first, both statuses, booking shape with event summary', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ ticketPriceCents: 50_000 });
    const base = Date.now();
    const b1 = await insertBooking(alice, event, {
      createdAt: new Date(base - 3000),
      status: 'CANCELLED',
      cancelledAt: new Date(base - 1000),
    });
    const b2 = await insertBooking(alice, event, { createdAt: new Date(base - 2000), tickets: 2 });
    const b3 = await insertBooking(alice, event, { createdAt: new Date(base - 500) });

    const res = await listMine(alice);

    expect(res.status).toBe(200);
    expect(Object.keys(res.body as object)).toEqual(['items']);
    const items = itemsOf(res);
    expect(items.map((item) => item.id)).toEqual([b3.id, b2.id, b1.id]);
    expect(items[2]).toMatchObject({
      status: 'CANCELLED',
      cancelledAt: new Date(base - 1000).toISOString(),
    });
    expect(items[1]).toEqual({
      id: b2.id,
      tickets: 2,
      unitPriceCents: 50_000,
      totalPriceCents: 100_000,
      status: 'CONFIRMED',
      createdAt: new Date(base - 2000).toISOString(),
      cancelledAt: null,
      event: {
        id: event.id,
        code: event.code,
        name: event.name,
        venue: event.venue,
        startsAt: event.startsAt.toISOString(),
        isDeleted: false,
      },
    });
  });

  it('TC-API-MYB-03: a new user gets { items: [] }', async () => {
    const user = await createUser();

    const res = await listMine(user);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [] });
  });

  it('TC-API-MYB-04: a booking of a soft-deleted event is included with isDeleted true', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent();
    const booking = await insertBooking(alice, event);
    const admin = await createAdmin();
    await request(createApp()).delete(`/api/events/${event.id}`).set(authHeader(admin)).expect(204); // cancels the confirmed booking (BR-13)

    const items = itemsOf(await listMine(alice));

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: booking.id,
      status: 'CANCELLED',
      event: { id: event.id, name: event.name, isDeleted: true },
    });
  });

  it('TC-API-MYB-05: is not paginated', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent();
    const ticketPriceCents = event.ticketPriceCents;
    await prisma.booking.createMany({
      data: Array.from({ length: 60 }, () => ({
        userId: alice.id,
        eventId: event.id,
        tickets: 1,
        unitPriceCents: ticketPriceCents,
        totalPriceCents: BigInt(ticketPriceCents),
      })),
    });

    const res = await listMine(alice);

    expect(itemsOf(res)).toHaveLength(60);
    expect(Object.keys(res.body as object)).toEqual(['items']);
  });

  it('TC-API-MYB-06: equal createdAt is ordered by id descending', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent();
    const createdAt = new Date();
    const first = await insertBooking(alice, event, { createdAt });
    const second = await insertBooking(alice, event, { createdAt });
    const expected = [first.id, second.id].sort().reverse();

    expect(itemsOf(await listMine(alice)).map((item) => item.id)).toEqual(expected);
    expect(itemsOf(await listMine(alice)).map((item) => item.id)).toEqual(expected);
  });

  it('TC-API-BOOK-13: a BIGINT total is listed as a JSON number', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 100_000, ticketPriceCents: 10_000_000 });
    await insertBooking(alice, event, { tickets: 100_000 });

    const [item] = itemsOf(await listMine(alice));

    expect(item?.totalPriceCents).toBe(1_000_000_000_000);
    expect(typeof item?.totalPriceCents).toBe('number');
  });

  it('TC-API-BOOK-12: a later price change does not alter existing bookings (BR-22)', async () => {
    const alice = await createUser();
    const event = await createUpcomingEvent({ capacity: 10, ticketPriceCents: 50_000 });
    const app = createApp();
    const first = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set(authHeader(alice))
      .send({ tickets: 2 })
      .expect(201);
    const admin = await createAdmin();
    await request(app)
      .put(`/api/events/${event.id}`)
      .set(authHeader(admin))
      .send({
        code: event.code,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: event.startsAt.toISOString(),
        ticketPriceCents: 75_000,
      })
      .expect(200);

    const second = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set(authHeader(alice))
      .send({ tickets: 1 })
      .expect(201);
    const items = itemsOf(await listMine(alice));

    const firstId = (first.body as BookingItem).id;
    const secondId = (second.body as BookingItem).id;
    expect(items.find((item) => item.id === firstId)).toMatchObject({
      unitPriceCents: 50_000,
      totalPriceCents: 100_000,
    });
    expect(items.find((item) => item.id === secondId)).toMatchObject({
      unitPriceCents: 75_000,
      totalPriceCents: 75_000,
    });
    const row = await prisma.booking.findUniqueOrThrow({ where: { id: firstId } });
    expect(row.unitPriceCents).toBe(50_000);
    expect(row.totalPriceCents).toBe(100_000n);
  });

  it('no token → 401; a deleted user’s token → 401', async () => {
    const ghost = await createUser();
    await prisma.user.delete({ where: { id: ghost.id } });

    expectError(await request(createApp()).get('/api/bookings/me'), 401, 'UNAUTHENTICATED');
    expectError(await listMine(ghost), 401, 'UNAUTHENTICATED');
  });
});
