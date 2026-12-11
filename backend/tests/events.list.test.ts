import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { dbNow } from './helpers/db.js';
import { EVENT_KEYS, type EventPage } from './helpers/events.js';
import { detailFields, expectError } from './helpers/expectError.js';
import {
  authHeader,
  createAdmin,
  createUpcomingEvent,
  createUser,
  insertDeletedEvent,
  insertStartedEvent,
} from './helpers/factories.js';

const HOUR_MS = 3_600_000;

async function hoursFromNow(hours: number): Promise<Date> {
  return new Date((await dbNow()).getTime() + hours * HOUR_MS);
}

async function listAsUser(query = '') {
  const user = await createUser();
  return request(createApp()).get(`/api/events${query}`).set(authHeader(user));
}

describe('GET /api/events: upcoming events (REQ-07, BR-14)', () => {
  it('lists upcoming non-deleted events sorted by startsAt, sold-out included', async () => {
    const e1 = await createUpcomingEvent({ startsAt: await hoursFromNow(3) });
    const e2 = await createUpcomingEvent({ startsAt: await hoursFromNow(1) });
    const soldOut = await createUpcomingEvent({
      startsAt: await hoursFromNow(2),
      capacity: 5,
      seatsAvailable: 0,
    });
    await insertStartedEvent();
    await insertDeletedEvent();

    const res = await listAsUser();

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const body = res.body as EventPage;
    expect(body.items.map((event) => event.id)).toEqual([e2.id, soldOut.id, e1.id]);
    expect(body.total).toBe(3);
    expect(Object.keys(body.items[0] ?? {}).sort()).toEqual(EVENT_KEYS);
    expect(body.items[1]?.seatsAvailable).toBe(0);
  });

  it('returns 401 without a token', async () => {
    const res = await request(createApp()).get('/api/events');
    expectError(res, 401, 'UNAUTHENTICATED');
  });
});

describe('GET /api/events: pagination (BR-26, DEC-024, DEC-058)', () => {
  async function thirteenEvents(): Promise<void> {
    for (let i = 1; i <= 13; i++) await createUpcomingEvent({ startsAt: await hoursFromNow(i) });
  }

  it('breaks startsAt ties by id so pages never repeat or skip an event', async () => {
    const startsAt = await hoursFromNow(2);
    const created = [];
    for (let i = 0; i < 13; i++) created.push(await createUpcomingEvent({ startsAt }));
    const user = await createUser();
    const app = createApp();
    const idsOf = async (query: string) =>
      (
        (await request(app).get(`/api/events${query}`).set(authHeader(user))).body as EventPage
      ).items.map((item) => item.id);

    const paged = [...(await idsOf('')), ...(await idsOf('?page=2'))];

    expect(paged).toEqual(created.map((event) => event.id).sort());
  });

  it('pages with the defaults, page=2 and a page beyond the end', async () => {
    await thirteenEvents();
    const user = await createUser();
    const app = createApp();
    const get = (query: string) => request(app).get(`/api/events${query}`).set(authHeader(user));

    const first = (await get('')).body as EventPage;
    expect(first.items).toHaveLength(12);
    expect(first).toMatchObject({ page: 1, pageSize: 12, total: 13 });

    const second = (await get('?page=2')).body as EventPage;
    expect(second.items).toHaveLength(1);
    expect(second).toMatchObject({ page: 2, pageSize: 12, total: 13 });
    expect((second.items[0]?.startsAt ?? '') > (first.items[11]?.startsAt ?? '')).toBe(true);

    const beyond = await get('?page=3');
    expect(beyond.status).toBe(200);
    expect(beyond.body).toEqual({ items: [], page: 3, pageSize: 12, total: 13 });

    const big = (await get('?pageSize=50')).body as EventPage;
    expect(big.items).toHaveLength(13);
    expect(big.pageSize).toBe(50);
  });

  it.each([
    ['pageSize=51', 'pageSize'],
    ['pageSize=0', 'pageSize'],
    ['page=0', 'page'],
    ['page=abc', 'page'],
    ['page=1.5', 'page'],
    ['sort=x', 'sort'],
  ])('rejects %s with 400 naming the field', async (query, field) => {
    const res = await listAsUser(`?${query}`);
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain(field);
  });
});

describe('GET /api/events?includePast (admin only, DEC-058)', () => {
  it('lets an admin see past non-deleted events but never deleted ones', async () => {
    const upcoming = await createUpcomingEvent();
    const past = await insertStartedEvent();
    const pastDeleted = await insertStartedEvent({ deletedAt: await dbNow() });
    await insertDeletedEvent();
    const admin = await createAdmin();

    const res = await request(createApp())
      .get('/api/events?includePast=true')
      .set(authHeader(admin));

    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const ids = (res.body as EventPage).items.map((event) => event.id);
    expect(ids).toEqual([past.id, upcoming.id]);
    expect(ids).not.toContain(pastDeleted.id);
  });

  it('returns 403 for a USER with includePast=true', async () => {
    expectError(await listAsUser('?includePast=true'), 403, 'FORBIDDEN');
  });

  it('returns 403, not 400, for a USER who repeats includePast=true', async () => {
    expectError(await listAsUser('?includePast=true&includePast=true'), 403, 'FORBIDDEN');
    expectError(await listAsUser('?includePast=false&includePast=true'), 403, 'FORBIDDEN');
  });

  it('returns 403, not 400, for a USER with includePast=true and an invalid pageSize', async () => {
    expectError(await listAsUser('?includePast=true&pageSize=999'), 403, 'FORBIDDEN');
  });

  it('accepts includePast=false from a USER and lists upcoming events only', async () => {
    const upcoming = await createUpcomingEvent();
    await insertStartedEvent();
    const res = await listAsUser('?includePast=false');
    expect(res.status).toBe(200);
    expect((res.body as EventPage).items.map((event) => event.id)).toEqual([upcoming.id]);
  });

  it('rejects includePast=yes from an admin with 400', async () => {
    const admin = await createAdmin();
    const res = await request(createApp())
      .get('/api/events?includePast=yes')
      .set(authHeader(admin));
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain('includePast');
  });
});
