import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { dbNow } from './helpers/db.js';
import type { EventPage } from './helpers/events.js';
import {
  authHeader,
  createUpcomingEvent,
  createUser,
  insertDeletedEvent,
  insertStartedEvent,
} from './helpers/factories.js';
import { detailFields, expectError } from './helpers/expectError.js';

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

describe('GET /api/events/search: combined filters, visibility and paging (BR-15, BR-26)', () => {
  it('AND-combines filters', async () => {
    await createUpcomingEvent({ name: 'Arena gig', venue: 'Arena', category: 'CONCERT' });
    await createUpcomingEvent({ name: 'Arena match', venue: 'Arena', category: 'SPORTS' });
    await createUpcomingEvent({ name: 'Dome gig', venue: 'Dome', category: 'CONCERT' });
    expect(await searchNames('?venue=arena&category=CONCERT')).toEqual(['Arena gig']);
  });

  it('never returns past or deleted events, even with from in the past', async () => {
    await createUpcomingEvent({ name: 'Common upcoming' });
    await insertStartedEvent({ name: 'Common past' });
    await insertDeletedEvent({ name: 'Common deleted' });
    const weekAgo = new Date((await dbNow()).getTime() - 7 * 24 * HOUR_MS).toISOString();
    expect(await searchNames(`?name=common&from=${weekAgo}`)).toEqual(['Common upcoming']);
  });

  it('without filters returns the same page as the list, sorted and paginated', async () => {
    for (let i = 13; i >= 1; i--) await createUpcomingEvent({ startsAt: await hoursFromNow(i) });
    const user = await createUser();
    const app = createApp();
    const list = await request(app).get('/api/events').set(authHeader(user));
    const found = await request(app).get('/api/events/search').set(authHeader(user));
    expect(found.status).toBe(200);
    expect(found.body).toEqual(list.body);
    const page = found.body as EventPage;
    expect(page).toMatchObject({ page: 1, pageSize: 12, total: 13 });
    const starts = page.items.map((event) => event.startsAt);
    expect(starts).toEqual([...starts].sort());

    const second = await request(app)
      .get('/api/events/search?page=2&pageSize=12')
      .set(authHeader(user));
    expect((second.body as EventPage).items).toHaveLength(1);
  });

  it('returns an empty page when nothing matches', async () => {
    await createUpcomingEvent();
    const res = await search('?name=zzz');
    expect(res.body).toEqual({ items: [], page: 1, pageSize: 12, total: 0 });
  });

  it('returns 401 without a token', async () => {
    expectError(await request(createApp()).get('/api/events/search'), 401, 'UNAUTHENTICATED');
  });
});

describe('GET /api/events/search: strict query (DEC-058, DEC-063)', () => {
  it.each([
    ['sort=name', 'sort'],
    ['includePast=true', 'includePast'],
    ['category=OPERA', 'category'],
    ['category=concert', 'category'],
    ['from=yesterday', 'from'],
    ['to=2027-01-16T14:00:00', 'to'],
    ['minPriceCents=-1', 'minPriceCents'],
    ['minPriceCents=1.5', 'minPriceCents'],
    ['maxPriceCents=10000001', 'maxPriceCents'],
    ['pageSize=51', 'pageSize'],
    ['minPriceCents=500&maxPriceCents=100', 'minPriceCents'],
    ['from=2027-02-01T00:00:00Z&to=2027-01-01T00:00:00Z', 'from'],
    [`name=${'x'.repeat(121)}`, 'name'],
  ])('rejects %s with 400 naming the field', async (query, field) => {
    const res = await search(`?${query}`);
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain(field);
  });

  it('accepts equal bounds: from = to and minPriceCents = maxPriceCents', async () => {
    const t = await hoursFromNow(2);
    await createUpcomingEvent({ name: 'exact', startsAt: t, ticketPriceCents: 700 });
    const iso = t.toISOString();
    expect(await searchNames(`?from=${iso}&to=${iso}&minPriceCents=700&maxPriceCents=700`)).toEqual(
      ['exact'],
    );
  });

  it('treats empty or whitespace-only values as absent', async () => {
    await createUpcomingEvent({ name: 'One' });
    await createUpcomingEvent({ name: 'Two' });
    const blank = '?name=&venue=%20%20&category=&from=&to=&minPriceCents=&maxPriceCents=';
    expect(await searchNames(blank)).toEqual(['One', 'Two']);
  });

  it('is not parsed as /:id', async () => {
    const res = await search('');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], total: 0 });
  });

  it('treats an injection string as a literal', async () => {
    await createUpcomingEvent();
    await createUpcomingEvent();
    const res = await search(`?name=${encodeURIComponent("' OR 1=1 --")}`);
    expect(res.status).toBe(200);
    expect((res.body as EventPage).items).toEqual([]);
  });
});

describe('GET /api/events/search: % and _ match literally (DEC-058, Risk R2)', () => {
  it('name=50% matches only names containing "50%"', async () => {
    await createUpcomingEvent({ name: '50% Off Comedy' });
    await createUpcomingEvent({ name: '500 Club Night' });
    expect(await searchNames('?name=50%25')).toEqual(['50% Off Comedy']);
  });

  it('name=A_B matches "A_B Show" but not "AXB Show" or "abc"', async () => {
    await createUpcomingEvent({ name: 'A_B Show' });
    await createUpcomingEvent({ name: 'AXB Show' });
    await createUpcomingEvent({ name: 'abc' });
    expect(await searchNames('?name=A_B')).toEqual(['A_B Show']);
    expect(await searchNames('?name=a_c')).toEqual([]);
  });

  it('a backslash is literal too', async () => {
    await createUpcomingEvent({ venue: 'Hall \\ East', name: 'slash' });
    await createUpcomingEvent({ venue: 'Hall East', name: 'plain' });
    expect(await searchNames(`?venue=${encodeURIComponent('l \\ E')}`)).toEqual(['slash']);
  });
});
