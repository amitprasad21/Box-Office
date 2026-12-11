import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { dbNow } from './helpers/db.js';
import { detailFields, expectError } from './helpers/expectError.js';
import { EVENT_KEYS, type EventBody } from './helpers/events.js';
import {
  authHeader,
  buildEventInput,
  createAdmin,
  createUser,
  insertDeletedEvent,
} from './helpers/factories.js';

async function createAsAdmin(body: object) {
  const admin = await createAdmin();
  return request(createApp()).post('/api/events').set(authHeader(admin)).send(body);
}

describe('POST /api/events: happy path (REQ-06, REQ-15, BR-11)', () => {
  it('returns 201 with the canonical event shape and seatsAvailable = capacity', async () => {
    const input = await buildEventInput({ capacity: 50 });
    const res = await createAsAdmin(input);

    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const body = res.body as EventBody;
    expect(Object.keys(body).sort()).toEqual(EVENT_KEYS);
    expect(body).toMatchObject({
      code: input.code,
      name: input.name,
      venue: input.venue,
      category: 'CONCERT',
      description: null,
      imageUrl: null,
      startsAt: input.startsAt,
      ticketPriceCents: 50_000,
      capacity: 50,
      seatsAvailable: 50,
    });
    const row = await prisma.event.findUniqueOrThrow({ where: { id: body.id } });
    expect(row.seatsAvailable).toBe(50);
    expect(row.deletedAt).toBeNull();
  });

  it('stores the code trimmed and uppercased', async () => {
    const res = await createAsAdmin(await buildEventInput({ code: ' rock-01 ' }));
    expect(res.status).toBe(201);
    expect((res.body as EventBody).code).toBe('ROCK-01');
    expect(await prisma.event.count({ where: { code: 'ROCK-01' } })).toBe(1);
  });

  it('returns startsAt in ISO UTC when given with an offset', async () => {
    const input = await buildEventInput();
    const utc = new Date(input.startsAt);
    const withOffset = new Date(utc.getTime() + 330 * 60_000).toISOString().replace('Z', '+05:30');
    const res = await createAsAdmin({ ...input, startsAt: withOffset });
    expect(res.status).toBe(201);
    expect((res.body as EventBody).startsAt).toBe(utc.toISOString());
  });

  it('keeps optional description and imageUrl when given', async () => {
    const res = await createAsAdmin(
      await buildEventInput({
        description: '  An evening of music.  ',
        imageUrl: 'https://images.example.com/a.jpg',
      }),
    );
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      description: 'An evening of music.',
      imageUrl: 'https://images.example.com/a.jpg',
    });
  });
});

describe('POST /api/events: access (AC-ADM-01)', () => {
  it('returns 401 without a token', async () => {
    const res = await request(createApp())
      .post('/api/events')
      .send(await buildEventInput());
    expectError(res, 401, 'UNAUTHENTICATED');
    expect(await prisma.event.count()).toBe(0);
  });

  it('returns 403 for a USER', async () => {
    const user = await createUser();
    const res = await request(createApp())
      .post('/api/events')
      .set(authHeader(user))
      .send(await buildEventInput());
    expectError(res, 403, 'FORBIDDEN');
    expect(await prisma.event.count()).toBe(0);
  });

  it('returns 403, not 400, for a USER with an invalid body (check order)', async () => {
    const user = await createUser();
    const res = await request(createApp()).post('/api/events').set(authHeader(user)).send({});
    expectError(res, 403, 'FORBIDDEN');
  });
});

describe('POST /api/events: field validation (BR-20, BR-21, BR-11)', () => {
  const long = (n: number) => 'x'.repeat(n);
  const httpsUrl = (length: number) => {
    const prefix = 'https://images.example.com/';
    return prefix + 'a'.repeat(length - prefix.length);
  };

  const invalid: [string, Record<string, unknown>, string][] = [
    ['code of 2 characters', { code: 'ab' }, 'code'],
    ['code of 21 characters', { code: 'A'.repeat(21) }, 'code'],
    ['code with an underscore', { code: 'ROCK_01' }, 'code'],
    ['code with a space', { code: 'ROCK 01' }, 'code'],
    ['empty name', { name: '' }, 'name'],
    ['whitespace-only name', { name: '   ' }, 'name'],
    ['name of 121 characters', { name: long(121) }, 'name'],
    ['empty venue', { venue: '' }, 'venue'],
    ['venue of 121 characters', { venue: long(121) }, 'venue'],
    ['category OPERA', { category: 'OPERA' }, 'category'],
    ['lower-case category', { category: 'concert' }, 'category'],
    ['description of 2001 characters', { description: long(2001) }, 'description'],
    ['ftp imageUrl', { imageUrl: 'ftp://x/a.jpg' }, 'imageUrl'],
    ['javascript imageUrl', { imageUrl: 'javascript:alert(1)' }, 'imageUrl'],
    ['data imageUrl', { imageUrl: 'data:text/html,x' }, 'imageUrl'],
    ['imageUrl that is not a URL', { imageUrl: 'not a url' }, 'imageUrl'],
    ['imageUrl of 2049 characters', { imageUrl: httpsUrl(2049) }, 'imageUrl'],
    ['price -1', { ticketPriceCents: -1 }, 'ticketPriceCents'],
    ['price 10.5', { ticketPriceCents: 10.5 }, 'ticketPriceCents'],
    ['price 10,000,001', { ticketPriceCents: 10_000_001 }, 'ticketPriceCents'],
    ['price as a string', { ticketPriceCents: '100' }, 'ticketPriceCents'],
    ['capacity 0', { capacity: 0 }, 'capacity'],
    ['capacity 100,001', { capacity: 100_001 }, 'capacity'],
    ['capacity 1.5', { capacity: 1.5 }, 'capacity'],
    ['seatsAvailable in the body', { seatsAvailable: 10 }, 'seatsAvailable'],
    ['an id in the body', { id: '8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10' }, 'id'],
    ['startsAt that is not a date', { startsAt: 'soon' }, 'startsAt'],
    ['startsAt without an offset', { startsAt: '2027-01-16T14:00:00' }, 'startsAt'],
    ['missing name', { name: undefined }, 'name'],
  ];

  it.each(invalid)('rejects %s with 400 naming the field', async (_label, override, field) => {
    const res = await createAsAdmin(await buildEventInput(override));
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain(field);
    expect(await prisma.event.count()).toBe(0);
  });

  const valid: [string, Record<string, unknown>][] = [
    ['code of 3 characters', { code: 'ABC' }],
    ['code of 20 characters', { code: 'A'.repeat(20) }],
    ['name and venue of 120 characters', { name: long(120), venue: long(120) }],
    ['description of 2000 characters', { description: long(2000) }],
    ['imageUrl of 2048 characters', { imageUrl: httpsUrl(2048) }],
    ['http imageUrl', { imageUrl: 'http://images.example.com/a.jpg' }],
    ['price 0 (free event)', { ticketPriceCents: 0 }],
    ['price 10,000,000', { ticketPriceCents: 10_000_000 }],
    ['capacity 1', { capacity: 1 }],
    ['capacity 100,000', { capacity: 100_000 }],
    ['null description and imageUrl', { description: null, imageUrl: null }],
  ];

  it.each(valid)('accepts %s', async (_label, override) => {
    const res = await createAsAdmin(await buildEventInput(override));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
  });

  it.each(['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'COMEDY', 'OTHER'])(
    'accepts category %s',
    async (category) => {
      const res = await createAsAdmin(await buildEventInput({ category }));
      expect(res.status).toBe(201);
    },
  );
});

describe('POST /api/events: startsAt must be in the future by the DB clock (BR-06)', () => {
  it('rejects startsAt one minute ago with 400 on startsAt and creates no row', async () => {
    const past = new Date((await dbNow()).getTime() - 60_000).toISOString();
    const res = await createAsAdmin(await buildEventInput({ startsAt: past }));
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['startsAt']);
    expect(await prisma.event.count()).toBe(0);
  });

  it('accepts startsAt one hour ahead', async () => {
    const future = new Date((await dbNow()).getTime() + 3_600_000).toISOString();
    const res = await createAsAdmin(await buildEventInput({ startsAt: future }));
    expect(res.status).toBe(201);
  });
});

describe('POST /api/events: code uniqueness (BR-01, DEC-057)', () => {
  it('returns 409 EVENT_CODE_TAKEN for the same code in another case or with spaces', async () => {
    const admin = await createAdmin();
    const app = createApp();
    const post = async (code: string) =>
      request(app)
        .post('/api/events')
        .set(authHeader(admin))
        .send(await buildEventInput({ code }));

    expect((await post('ROCK-01')).status).toBe(201);
    expectError(await post('ROCK-01'), 409, 'EVENT_CODE_TAKEN');
    expectError(await post(' rock-01 '), 409, 'EVENT_CODE_TAKEN');
    expect(await prisma.event.count({ where: { code: 'ROCK-01' } })).toBe(1);
  });

  it('keeps the code of a soft-deleted event reserved', async () => {
    await insertDeletedEvent({ code: 'ROCK-01' });
    const res = await createAsAdmin(await buildEventInput({ code: 'rock-01' }));
    expectError(res, 409, 'EVENT_CODE_TAKEN');
  });

  it('lets exactly one of two parallel creates with the same code win (TC-CONC-EVT-02)', async () => {
    const admin = await createAdmin();
    const app = createApp();
    const body = await buildEventInput({ code: 'PAR-01' });
    const responses = await Promise.all(
      [1, 2].map(() => request(app).post('/api/events').set(authHeader(admin)).send(body)),
    );
    const statuses = responses.map((res) => res.status).sort();
    expect(statuses).toEqual([201, 409]);
    const loser = responses.find((res) => res.status === 409);
    if (loser) expectError(loser, 409, 'EVENT_CODE_TAKEN');
    expect(await prisma.event.count({ where: { code: 'PAR-01' } })).toBe(1);
  });
});
