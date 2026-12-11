import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { User } from '@prisma/client';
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
import { expectInventoryInvariant } from './helpers/invariant.js';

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

/** Books through the real endpoint (BR-04 copies the price onto the booking). */
async function bookVia(user: User, eventId: string, tickets: number): Promise<string> {
  const res = await request(createApp())
    .post(`/api/events/${eventId}/book`)
    .set(authHeader(user))
    .send({ tickets })
    .expect(201);
  return (res.body as { id: string }).id;
}

function cancelVia(user: User, bookingId: string) {
  return request(createApp()).post(`/api/bookings/${bookingId}/cancel`).set(authHeader(user));
}

describe('DELETE /api/events/:id: bookings (BR-13, DEC-057)', () => {
  it('TC-API-EVT-27: cancels the confirmed bookings of an upcoming event without restoring seats', async () => {
    const event = await createUpcomingEvent({ capacity: 10 });
    const alice = await createUser();
    const bob = await createUser();
    const a1 = await bookVia(alice, event.id, 2);
    const a2 = await bookVia(alice, event.id, 3);
    const b1 = await bookVia(bob, event.id, 1);
    await cancelVia(bob, b1).expect(200);
    const t1 = (await prisma.booking.findUniqueOrThrow({ where: { id: b1 } })).cancelledAt;
    expect(t1).not.toBeNull();

    const res = await deleteAsAdmin(event.id);
    expect(res.status, JSON.stringify(res.body)).toBe(204);

    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    for (const id of [a1, a2]) {
      const after = await prisma.booking.findUniqueOrThrow({ where: { id } });
      expect(after.status).toBe('CANCELLED');
      expect(after.cancelledAt).toEqual(row.deletedAt);
    }
    const bobAfter = await prisma.booking.findUniqueOrThrow({ where: { id: b1 } });
    expect(bobAfter.cancelledAt).toEqual(t1);
    expect(row.seatsAvailable).toBe(5); // 10 - 2 - 3; not restored (BR-13)

    const mine = await request(createApp()).get('/api/bookings/me').set(authHeader(alice));
    expect(mine.status).toBe(200);
    const items = (mine.body as { items: { id: string; status: string; event: unknown }[] }).items;
    expect(items.map((item) => item.id).sort()).toEqual([a1, a2].sort());
    for (const item of items) {
      expect(item).toMatchObject({ status: 'CANCELLED', event: { id: event.id, isDeleted: true } });
    }
    expectError(await cancelVia(alice, a1), 409, 'ALREADY_CANCELLED');
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(
      5,
    );
  });
});

describe('DELETE /api/events/:id: started events keep their bookings (DEC-057)', () => {
  it('TC-API-EVT-28: leaves CONFIRMED bookings of a started event untouched', async () => {
    const event = await createUpcomingEvent({ capacity: 5 });
    const alice = await createUser();
    const bookingId = await bookVia(alice, event.id, 2);
    // The API refuses past dates, so the event is moved into the past through Prisma.
    await prisma.event.update({
      where: { id: event.id },
      data: { startsAt: new Date(Date.now() - 60_000) },
    });

    expect((await deleteAsAdmin(event.id)).status).toBe(204);

    const after = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(after).toMatchObject({ status: 'CONFIRMED', cancelledAt: null });
    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.seatsAvailable).toBe(3);
    await expectInventoryInvariant(event.id);
  });
});
