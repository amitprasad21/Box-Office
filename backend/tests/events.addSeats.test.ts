import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { EVENT_KEYS, type EventBody } from './helpers/events.js';
import { detailFields, expectError } from './helpers/expectError.js';
import {
  authHeader,
  createAdmin,
  createUpcomingEvent,
  createUser,
  insertDeletedEvent,
  insertStartedEvent,
} from './helpers/factories.js';

async function addSeatsAsAdmin(id: string, body: unknown) {
  const admin = await createAdmin();
  return request(createApp())
    .post(`/api/events/${id}/add-seats`)
    .set(authHeader(admin))
    .send(body as object);
}

describe('POST /api/events/:id/add-seats: happy path (REQ-12, BR-12)', () => {
  it('increments capacity and seatsAvailable of a sold-out event by the same amount', async () => {
    const event = await createUpcomingEvent({ capacity: 10, seatsAvailable: 0 });
    const res = await addSeatsAsAdmin(event.id, { seats: 5 });

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const body = res.body as EventBody;
    expect(Object.keys(body).sort()).toEqual(EVENT_KEYS);
    expect(body).toMatchObject({ id: event.id, capacity: 15, seatsAvailable: 5 });
    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(row).toMatchObject({ capacity: 15, seatsAvailable: 5 });
  });

  it('keeps already-booked seats booked (capacity 10, 7 left, +5)', async () => {
    const event = await createUpcomingEvent({ capacity: 10, seatsAvailable: 7 });
    const res = await addSeatsAsAdmin(event.id, { seats: 5 });
    expect(res.body).toMatchObject({ capacity: 15, seatsAvailable: 12 });
  });
});

describe('POST /api/events/:id/add-seats: validation and access (AC-ADM-01, AC-ADM-04)', () => {
  it.each([
    ['seats 0', { seats: 0 }, 'seats'],
    ['seats -1', { seats: -1 }, 'seats'],
    ['seats 1.5', { seats: 1.5 }, 'seats'],
    ['seats as a string', { seats: '5' }, 'seats'],
    ['seats 100,001', { seats: 100_001 }, 'seats'],
    ['a missing seats', {}, 'seats'],
    ['an extra key', { seats: 1, note: 'x' }, 'note'],
  ])('rejects %s with 400 and leaves the event unchanged', async (_label, body, field) => {
    const event = await createUpcomingEvent({ capacity: 10 });
    const res = await addSeatsAsAdmin(event.id, body);
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain(field);
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toEqual(event);
  });

  it('accepts seats 1', async () => {
    const event = await createUpcomingEvent({ capacity: 10 });
    const res = await addSeatsAsAdmin(event.id, { seats: 1 });
    expect(res.status).toBe(200);
    expect((res.body as EventBody).capacity).toBe(11);
  });

  it('returns 400 on id for a malformed UUID', async () => {
    const res = await addSeatsAsAdmin('abc', { seats: 1 });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain('id');
  });

  it('returns 403, not 400, for a USER with an invalid body', async () => {
    const event = await createUpcomingEvent();
    const user = await createUser();
    const res = await request(createApp())
      .post(`/api/events/${event.id}/add-seats`)
      .set(authHeader(user))
      .send({ seats: 0 });
    expectError(res, 403, 'FORBIDDEN');
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toEqual(event);
  });

  it('returns 401 without a token', async () => {
    const res = await request(createApp())
      .post(`/api/events/${randomUUID()}/add-seats`)
      .send({ seats: 1 });
    expectError(res, 401, 'UNAUTHENTICATED');
  });
});

describe('POST /api/events/:id/add-seats: existence and started (BR-07, BR-13)', () => {
  it('returns 404 for an unknown UUID', async () => {
    expectError(await addSeatsAsAdmin(randomUUID(), { seats: 5 }), 404, 'NOT_FOUND');
  });

  it('returns 404 for a soft-deleted event and leaves it unchanged', async () => {
    const deleted = await insertDeletedEvent();
    expectError(await addSeatsAsAdmin(deleted.id, { seats: 5 }), 404, 'NOT_FOUND');
    expect(await prisma.event.findUniqueOrThrow({ where: { id: deleted.id } })).toEqual(deleted);
  });

  it('returns 409 EVENT_STARTED for a started event and leaves it unchanged', async () => {
    const started = await insertStartedEvent();
    expectError(await addSeatsAsAdmin(started.id, { seats: 5 }), 409, 'EVENT_STARTED');
    expect(await prisma.event.findUniqueOrThrow({ where: { id: started.id } })).toEqual(started);
  });
});

describe('POST /api/events/:id/add-seats: capacity ceiling of 100,000 (DEC-055, DEC-063)', () => {
  it('accepts 99,999 + 1 (capacity 100,000)', async () => {
    const event = await createUpcomingEvent({ capacity: 99_999 });
    const res = await addSeatsAsAdmin(event.id, { seats: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ capacity: 100_000, seatsAvailable: 100_000 });
  });

  it('rejects 99,999 + 2 with 400 on seats and leaves the event unchanged', async () => {
    const event = await createUpcomingEvent({ capacity: 99_999 });
    const res = await addSeatsAsAdmin(event.id, { seats: 2 });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['seats']);
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toEqual(event);
  });

  it('rejects capacity 1 + 100,000 with 400', async () => {
    const event = await createUpcomingEvent({ capacity: 1 });
    expectError(await addSeatsAsAdmin(event.id, { seats: 100_000 }), 400, 'VALIDATION_ERROR');
  });

  it('reports EVENT_STARTED, not the ceiling, for a started event at 99,990 (TC-API-ADM-09)', async () => {
    const started = await insertStartedEvent({ capacity: 99_990 });
    expectError(await addSeatsAsAdmin(started.id, { seats: 20 }), 409, 'EVENT_STARTED');
  });

  it('lets only one of two parallel +10 at 99,990 succeed (TC-CONC-ADM-02)', async () => {
    const event = await createUpcomingEvent({ capacity: 99_990 });
    const admin = await createAdmin();
    const app = createApp();
    const responses = await Promise.all(
      [1, 2].map(() =>
        request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set(authHeader(admin))
          .send({ seats: 10 }),
      ),
    );
    expect(responses.map((res) => res.status).sort()).toEqual([200, 400]);
    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(row).toMatchObject({ capacity: 100_000, seatsAvailable: 100_000 });
  });

  it('caps 10 parallel +1 at 99,995 at exactly 5 successes', async () => {
    const event = await createUpcomingEvent({ capacity: 99_995 });
    const admin = await createAdmin();
    const app = createApp();
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set(authHeader(admin))
          .send({ seats: 1 }),
      ),
    );
    const statuses = responses.map((res) => res.status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(5);
    expect(statuses.filter((status) => status === 400)).toHaveLength(5);
    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.capacity).toBe(100_000);
  });
});
