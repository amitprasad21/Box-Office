import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import type { EventPage } from './helpers/events.js';
import { detailFields, expectError } from './helpers/expectError.js';
import {
  authHeader,
  buildEventInput,
  createAdmin,
  createUpcomingEvent,
  createUser,
  insertStartedEvent,
} from './helpers/factories.js';

async function deleteAsAdmin(id: string) {
  const admin = await createAdmin();
  return request(createApp()).delete(`/api/events/${id}`).set(authHeader(admin));
}

describe('DELETE /api/events/:id: soft delete (REQ-10, DEC-014)', () => {
  it('returns 204 with an empty body and keeps the row with deletedAt set', async () => {
    const event = await createUpcomingEvent();
    const res = await deleteAsAdmin(event.id);
    expect(res.status, JSON.stringify(res.body)).toBe(204);
    expect(res.text).toBe('');
    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.deletedAt).not.toBeNull();
    expect(row).toMatchObject({ capacity: event.capacity, seatsAvailable: event.seatsAvailable });
  });

  it('hides the event from list, search and includePast, and 404s every later write', async () => {
    const event = await createUpcomingEvent({ code: 'DEL-01', name: 'Deleted gig' });
    const admin = await createAdmin();
    const app = createApp();
    const auth = authHeader(admin);
    expect((await request(app).delete(`/api/events/${event.id}`).set(auth)).status).toBe(204);

    for (const path of [
      '/api/events',
      '/api/events?includePast=true',
      '/api/events/search?name=deleted',
    ]) {
      const res = await request(app).get(path).set(auth);
      expect(res.status).toBe(200);
      expect((res.body as EventPage).items.map((item) => item.id)).not.toContain(event.id);
    }
    const body = {
      code: event.code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      startsAt: event.startsAt.toISOString(),
      ticketPriceCents: event.ticketPriceCents,
    };
    expectError(
      await request(app).put(`/api/events/${event.id}`).set(auth).send(body),
      404,
      'NOT_FOUND',
    );
    expectError(
      await request(app).post(`/api/events/${event.id}/add-seats`).set(auth).send({ seats: 1 }),
      404,
      'NOT_FOUND',
    );
    expectError(await request(app).delete(`/api/events/${event.id}`).set(auth), 404, 'NOT_FOUND');
    const recreate = await request(app)
      .post('/api/events')
      .set(auth)
      .send(await buildEventInput({ code: 'DEL-01' }));
    expectError(recreate, 409, 'EVENT_CODE_TAKEN');
  });

  it('can delete a started event (BR-07)', async () => {
    const started = await insertStartedEvent();
    expect((await deleteAsAdmin(started.id)).status).toBe(204);
  });

  it('returns 404 for an unknown UUID and 400 on id for a malformed one', async () => {
    expectError(await deleteAsAdmin(randomUUID()), 404, 'NOT_FOUND');
    const res = await deleteAsAdmin('abc');
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain('id');
  });

  it('returns 403 for a USER and 401 without a token, leaving the event alone', async () => {
    const event = await createUpcomingEvent();
    const user = await createUser();
    const app = createApp();
    expectError(
      await request(app).delete(`/api/events/${event.id}`).set(authHeader(user)),
      403,
      'FORBIDDEN',
    );
    expectError(await request(app).delete(`/api/events/${event.id}`), 401, 'UNAUTHENTICATED');
    expect(
      (await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).deletedAt,
    ).toBeNull();
  });

  it('lets only one of two parallel deletes win', async () => {
    const event = await createUpcomingEvent();
    const admin = await createAdmin();
    const app = createApp();
    const responses = await Promise.all(
      [1, 2].map(() => request(app).delete(`/api/events/${event.id}`).set(authHeader(admin))),
    );
    expect(responses.map((res) => res.status).sort()).toEqual([204, 404]);
  });
});

/** Inserts a booking directly; the booking API belongs to another track. */
function insertBooking(
  userId: string,
  event: { id: string; ticketPriceCents: number },
  tickets: number,
  extra: { status?: 'CONFIRMED' | 'CANCELLED'; cancelledAt?: Date } = {},
) {
  return prisma.booking.create({
    data: {
      userId,
      eventId: event.id,
      tickets,
      unitPriceCents: event.ticketPriceCents,
      totalPriceCents: BigInt(event.ticketPriceCents) * BigInt(tickets),
      ...extra,
    },
  });
}

describe('DELETE /api/events/:id: bookings (BR-13, DEC-057)', () => {
  it('cancels the confirmed bookings of an upcoming event without restoring seats', async () => {
    const event = await createUpcomingEvent({ capacity: 10, seatsAvailable: 5 });
    const alice = await createUser();
    const bob = await createUser();
    const a1 = await insertBooking(alice.id, event, 2);
    const a2 = await insertBooking(alice.id, event, 3);
    const t1 = new Date(Date.UTC(2026, 0, 1));
    const b1 = await insertBooking(bob.id, event, 1, { status: 'CANCELLED', cancelledAt: t1 });

    expect((await deleteAsAdmin(event.id)).status).toBe(204);

    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    for (const booking of [a1, a2]) {
      const after = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
      expect(after.status).toBe('CANCELLED');
      expect(after.cancelledAt).toEqual(row.deletedAt);
    }
    const bobAfter = await prisma.booking.findUniqueOrThrow({ where: { id: b1.id } });
    expect(bobAfter.cancelledAt).toEqual(t1);
    expect(row.seatsAvailable).toBe(5);
  });
});

describe('DELETE /api/events/:id: started events keep their bookings (DEC-057)', () => {
  it('leaves CONFIRMED bookings of a started event untouched', async () => {
    const started = await insertStartedEvent({ capacity: 5, seatsAvailable: 3 });
    const alice = await createUser();
    const booking = await insertBooking(alice.id, started, 2);

    expect((await deleteAsAdmin(started.id)).status).toBe(204);

    const after = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(after).toMatchObject({ status: 'CONFIRMED', cancelledAt: null });
    const row = await prisma.event.findUniqueOrThrow({ where: { id: started.id } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.seatsAvailable).toBe(3);
  });
});
