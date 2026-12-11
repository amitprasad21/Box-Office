import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { dbNow } from './helpers/db.js';
import type { EventPage } from './helpers/events.js';
import { authHeader, createUpcomingEvent, createUser } from './helpers/factories.js';

const HOUR_MS = 3_600_000;

async function hoursFromNow(hours: number): Promise<Date> {
  return new Date((await dbNow()).getTime() + hours * HOUR_MS);
}

async function search(query: string) {
  const user = await createUser();
  return request(createApp()).get(`/api/events/search${query}`).set(authHeader(user));
}

async function searchNames(query: string): Promise<string[]> {
  const res = await search(query);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return (res.body as EventPage).items.map((event) => event.name).sort();
}

describe('GET /api/events/search: name (REQ-08, BR-15)', () => {
  it('matches a partial name case-insensitively', async () => {
    await createUpcomingEvent({ name: 'ROCK Night' });
    await createUpcomingEvent({ name: 'Hard Rock Live' });
    await createUpcomingEvent({ name: 'Jazz Evening' });
    expect(await searchNames('?name=rock')).toEqual(['Hard Rock Live', 'ROCK Night']);
  });
});

describe('GET /api/events/search: venue and category (BR-15)', () => {
  it('matches a partial venue case-insensitively', async () => {
    await createUpcomingEvent({ name: 'At the arena', venue: 'Bandra Kurla Arena' });
    await createUpcomingEvent({ name: 'At the dome', venue: 'NSCI Dome' });
    expect(await searchNames('?venue=ARENA')).toEqual(['At the arena']);
  });

  it('matches the category exactly', async () => {
    await createUpcomingEvent({ name: 'Gig', category: 'CONCERT' });
    await createUpcomingEvent({ name: 'Match', category: 'SPORTS' });
    expect(await searchNames('?category=SPORTS')).toEqual(['Match']);
  });
});

describe('GET /api/events/search: date and price ranges (BR-15)', () => {
  it('includes events exactly at from and to and excludes those just outside', async () => {
    const t = await hoursFromNow(2);
    const at = (ms: number) => new Date(t.getTime() + ms);
    const day = 24 * HOUR_MS;
    await createUpcomingEvent({ name: 'before', startsAt: at(-1) });
    await createUpcomingEvent({ name: 'at from', startsAt: at(0) });
    await createUpcomingEvent({ name: 'at to', startsAt: at(day) });
    await createUpcomingEvent({ name: 'after', startsAt: at(day + 1) });
    const query = `?from=${t.toISOString()}&to=${at(day).toISOString()}`;
    expect(await searchNames(query)).toEqual(['at from', 'at to']);
  });

  it('includes prices exactly at minPriceCents and maxPriceCents', async () => {
    for (const price of [49_999, 50_000, 100_000, 100_001]) {
      await createUpcomingEvent({ name: `p${price}`, ticketPriceCents: price });
    }
    expect(await searchNames('?minPriceCents=50000&maxPriceCents=100000')).toEqual([
      'p100000',
      'p50000',
    ]);
  });
});
