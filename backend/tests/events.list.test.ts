import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { dbNow } from './helpers/db.js';
import { EVENT_KEYS, type EventPage } from './helpers/events.js';
import { expectError } from './helpers/expectError.js';
import {
  authHeader,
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
