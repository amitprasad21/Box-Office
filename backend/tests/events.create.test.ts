import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { expectError } from './helpers/expectError.js';
import { EVENT_KEYS, type EventBody } from './helpers/events.js';
import { authHeader, buildEventInput, createAdmin, createUser } from './helpers/factories.js';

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
    const withOffset = new Date(utc.getTime() + 330 * 60_000)
      .toISOString()
      .replace('Z', '+05:30');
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
