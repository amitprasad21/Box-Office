import { randomUUID } from 'node:crypto';
import type { Event } from '@prisma/client';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { dbNow } from './helpers/db.js';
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

const DAY_MS = 24 * 3_600_000;

/** A full PUT body for `event` with overrides (full replacement, DEC-058). */
function updateBody(event: Event, overrides: Record<string, unknown> = {}) {
  return {
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt.toISOString(),
    ticketPriceCents: event.ticketPriceCents,
    ...overrides,
  };
}

async function putAsAdmin(id: string, body: object) {
  const admin = await createAdmin();
  return request(createApp()).put(`/api/events/${id}`).set(authHeader(admin)).send(body);
}

describe('PUT /api/events/:id: happy path (REQ-09)', () => {
  it('replaces every detail field and leaves the seat counts alone', async () => {
    const event = await createUpcomingEvent({ capacity: 10, seatsAvailable: 8 });
    const startsAt = new Date(event.startsAt.getTime() + DAY_MS).toISOString();
    const body = {
      code: 'NEW-CODE',
      name: '  New name ',
      venue: 'New venue',
      category: 'SPORTS',
      startsAt,
      ticketPriceCents: 179_900,
      description: 'Extended line-up.',
      imageUrl: 'https://images.example.com/b.jpg',
    };

    const res = await putAsAdmin(event.id, body);

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const updated = res.body as EventBody;
    expect(Object.keys(updated).sort()).toEqual(EVENT_KEYS);
    expect(updated).toMatchObject({
      id: event.id,
      code: 'NEW-CODE',
      name: 'New name',
      venue: 'New venue',
      category: 'SPORTS',
      startsAt,
      ticketPriceCents: 179_900,
      description: 'Extended line-up.',
      imageUrl: 'https://images.example.com/b.jpg',
      capacity: 10,
      seatsAvailable: 8,
    });
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(event.updatedAt.getTime());
    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(row).toMatchObject({ name: 'New name', capacity: 10, seatsAvailable: 8 });
  });

  it('normalises the code and does not conflict with its own code', async () => {
    const event = await createUpcomingEvent({ code: 'ROCK-01' });
    const res = await putAsAdmin(event.id, updateBody(event, { code: ' rock-01 ' }));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect((res.body as EventBody).code).toBe('ROCK-01');
  });

  it('clears an omitted or null description and imageUrl', async () => {
    const event = await createUpcomingEvent({
      description: 'Old',
      imageUrl: 'https://images.example.com/old.jpg',
    });
    const omitted = await putAsAdmin(event.id, updateBody(event));
    expect(omitted.status).toBe(200);
    expect(omitted.body).toMatchObject({ description: null, imageUrl: null });

    await prisma.event.update({
      where: { id: event.id },
      data: { description: 'Again', imageUrl: 'https://images.example.com/again.jpg' },
    });
    const nulled = await putAsAdmin(
      event.id,
      updateBody(event, { description: null, imageUrl: null }),
    );
    expect(nulled.status).toBe(200);
    const row = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(row).toMatchObject({ description: null, imageUrl: null });
  });
});

describe('PUT /api/events/:id: access and id (AC-ADM-01, BR-28)', () => {
  it('returns 401 without a token', async () => {
    const event = await createUpcomingEvent();
    const res = await request(createApp()).put(`/api/events/${event.id}`).send(updateBody(event));
    expectError(res, 401, 'UNAUTHENTICATED');
  });

  it('returns 403 for a USER, even with an invalid body', async () => {
    const event = await createUpcomingEvent();
    const user = await createUser();
    const res = await request(createApp())
      .put(`/api/events/${event.id}`)
      .set(authHeader(user))
      .send({});
    expectError(res, 403, 'FORBIDDEN');
  });

  it('returns 400 on id for a malformed UUID', async () => {
    const event = await createUpcomingEvent();
    const res = await putAsAdmin('abc', updateBody(event));
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain('id');
  });
});

describe('PUT /api/events/:id: strict body (BR-09, DEC-013)', () => {
  it.each([
    ['capacity', { capacity: 999 }],
    ['seatsAvailable', { seatsAvailable: 1 }],
    ['venue', { venue: undefined }],
    ['note', { note: 'x' }],
  ])(
    'rejects a body with %s problems with 400 and leaves the event unchanged',
    async (field, override) => {
      const event = await createUpcomingEvent();
      const res = await putAsAdmin(event.id, updateBody(event, override));
      expectError(res, 400, 'VALIDATION_ERROR');
      expect(detailFields(res)).toContain(field);
      expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toEqual(event);
    },
  );
});

describe('PUT /api/events/:id: existence (BR-13, DEC-059)', () => {
  it('returns 404 for an unknown UUID', async () => {
    const event = await createUpcomingEvent();
    const res = await putAsAdmin(randomUUID(), updateBody(event));
    expectError(res, 404, 'NOT_FOUND');
  });

  it('returns 404 for a soft-deleted event and leaves it unchanged', async () => {
    const deleted = await insertDeletedEvent();
    const res = await putAsAdmin(deleted.id, updateBody(deleted, { name: 'Changed' }));
    expectError(res, 404, 'NOT_FOUND');
    expect(await prisma.event.findUniqueOrThrow({ where: { id: deleted.id } })).toEqual(deleted);
  });
});

describe('PUT /api/events/:id: started events are read-only (BR-07, DEC-059)', () => {
  it('returns 409 EVENT_STARTED for a valid body and leaves the event unchanged', async () => {
    const started = await insertStartedEvent();
    const future = new Date((await dbNow()).getTime() + DAY_MS).toISOString();
    const res = await putAsAdmin(started.id, updateBody(started, { startsAt: future }));
    expectError(res, 409, 'EVENT_STARTED');
    expect(await prisma.event.findUniqueOrThrow({ where: { id: started.id } })).toEqual(started);
  });

  it('returns 409 EVENT_STARTED, not 400, when the body also has a past startsAt', async () => {
    const started = await insertStartedEvent();
    const past = new Date((await dbNow()).getTime() - DAY_MS).toISOString();
    const res = await putAsAdmin(started.id, updateBody(started, { startsAt: past }));
    expectError(res, 409, 'EVENT_STARTED');
  });

  it('returns 409 EVENT_STARTED, not EVENT_CODE_TAKEN, for a duplicate code', async () => {
    await createUpcomingEvent({ code: 'TAKEN-1' });
    const started = await insertStartedEvent();
    const res = await putAsAdmin(started.id, updateBody(started, { code: 'TAKEN-1' }));
    expectError(res, 409, 'EVENT_STARTED');
  });

  it('still returns 400 for a schema error on a started event', async () => {
    const started = await insertStartedEvent();
    const res = await putAsAdmin(started.id, updateBody(started, { name: '' }));
    expectError(res, 400, 'VALIDATION_ERROR');
  });
});

describe('PUT /api/events/:id: a changed startsAt must be in the future (BR-08, DEC-059)', () => {
  it('returns 400 on startsAt for now - 1 h and leaves the event unchanged', async () => {
    const event = await createUpcomingEvent();
    const past = new Date((await dbNow()).getTime() - 3_600_000).toISOString();
    const res = await putAsAdmin(event.id, updateBody(event, { startsAt: past }));
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['startsAt']);
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toEqual(event);
  });

  it('returns 400 on startsAt, not 409, when the code is also taken', async () => {
    await createUpcomingEvent({ code: 'TAKEN-1' });
    const event = await createUpcomingEvent();
    const past = new Date((await dbNow()).getTime() - 3_600_000).toISOString();
    const res = await putAsAdmin(event.id, updateBody(event, { startsAt: past, code: 'TAKEN-1' }));
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['startsAt']);
  });
});

describe('PUT /api/events/:id: code uniqueness (BR-01, DEC-057)', () => {
  it("returns 409 EVENT_CODE_TAKEN for another event's code and leaves the event unchanged", async () => {
    await createUpcomingEvent({ code: 'ROCK-01' });
    const jazz = await createUpcomingEvent({ code: 'JAZZ-01' });
    const res = await putAsAdmin(jazz.id, updateBody(jazz, { code: 'rock-01' }));
    expectError(res, 409, 'EVENT_CODE_TAKEN');
    expect(await prisma.event.findUniqueOrThrow({ where: { id: jazz.id } })).toEqual(jazz);
  });

  it('returns 409 EVENT_CODE_TAKEN for the code of a soft-deleted event', async () => {
    await insertDeletedEvent({ code: 'GONE-01' });
    const event = await createUpcomingEvent();
    const res = await putAsAdmin(event.id, updateBody(event, { code: 'GONE-01' }));
    expectError(res, 409, 'EVENT_CODE_TAKEN');
  });
});
