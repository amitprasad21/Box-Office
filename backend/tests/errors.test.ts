import { Prisma } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { AppError } from '../src/errors/AppError.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { detailFields, errorOf, expectError } from './helpers/expectError.js';

describe('unknown routes (DEC-058)', () => {
  it('GET /api/nope returns 404 NOT_FOUND in the envelope, not HTML', async () => {
    const res = await request(createApp()).get('/api/nope');
    expectError(res, 404, 'NOT_FOUND');
  });

  it('an unmatched method on a known path returns 404 NOT_FOUND', async () => {
    const res = await request(createApp()).delete('/api/health');
    expectError(res, 404, 'NOT_FOUND');
  });
});

describe('JSON body parsing (DEC-058)', () => {
  it('malformed JSON returns 400 VALIDATION_ERROR with field "body"', async () => {
    const res = await request(createApp())
      .post('/api/nope')
      .set('Content-Type', 'application/json')
      .send('{"name": ');
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(errorOf(res).message).toBe('Request body is not valid JSON.');
    expect(errorOf(res).details).toEqual([{ field: 'body', message: 'Malformed JSON.' }]);
  });

  it('a body over 100 kB returns 400 VALIDATION_ERROR, not 413', async () => {
    const res = await request(createApp())
      .post('/api/nope')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(101 * 1024) }));
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(errorOf(res).details).toEqual([
      { field: 'body', message: 'Request body is too large.' },
    ]);
  });

  it('a body just under 100 kB is parsed (reaches the not-found handler)', async () => {
    const res = await request(createApp())
      .post('/api/nope')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(99 * 1024) }));
    expectError(res, 404, 'NOT_FOUND');
  });
});

/** A throwaway app whose only route throws `error`, followed by the real errorHandler. */
function appThrowing(error: unknown) {
  const app = express();
  app.get('/boom', () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

describe('errorHandler mapping (DEC-023, DEC-032)', () => {
  it('an unknown thrown error returns 500 INTERNAL_ERROR with a generic message and no stack', async () => {
    const res = await request(appThrowing(new Error('db password is hunter2'))).get('/boom');
    expectError(res, 500, 'INTERNAL_ERROR');
    expect(errorOf(res).message).toBe('Something went wrong. Please try again later.');
    expect(JSON.stringify(res.body)).not.toMatch(/hunter2|at .*\.ts/);
  });

  it.each([
    ['UNAUTHENTICATED', 401],
    ['FORBIDDEN', 403],
    ['NOT_FOUND', 404],
    ['EVENT_STARTED', 409],
    ['INSUFFICIENT_SEATS', 409],
    ['RATE_LIMITED', 429],
  ] as const)('an AppError %s maps to status %i with its own message', async (code, status) => {
    const res = await request(appThrowing(new AppError(code, 'Specific message.'))).get('/boom');
    expectError(res, status, code);
    expect(errorOf(res).message).toBe('Specific message.');
  });

  it('a VALIDATION_ERROR AppError keeps its details', async () => {
    const details = [{ field: 'tickets', message: 'Too many.' }];
    const res = await request(appThrowing(new AppError('VALIDATION_ERROR', 'Bad.', details))).get(
      '/boom',
    );
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(errorOf(res).details).toEqual(details);
  });

  it('a ZodError returns 400 VALIDATION_ERROR with dotted field paths', async () => {
    const schema = z.object({ seat: z.object({ row: z.number() }), name: z.string() });
    const parsed = schema.safeParse({ seat: { row: 'A' }, name: 1 });
    const res = await request(appThrowing(parsed.error)).get('/boom');
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(errorOf(res).message).toBe('Request validation failed.');
    expect(detailFields(res)).toEqual(['seat.row', 'name']);
  });
});

describe('ZodError unknown keys', () => {
  it('reports each unknown key by name as its field (API-SPECIFICATION 2.1)', async () => {
    const parsed = z
      .strictObject({ name: z.string() })
      .safeParse({ name: 'x', role: 'ADMIN', x: 1 });
    const res = await request(appThrowing(parsed.error)).get('/boom');
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['role', 'x']);
  });
});

describe('Prisma unique violations (P2002)', () => {
  const p2002 = (target: unknown) =>
    new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: Prisma.prismaVersion.client,
      meta: { target },
    });

  it('on code returns 409 EVENT_CODE_TAKEN', async () => {
    const res = await request(appThrowing(p2002(['code']))).get('/boom');
    expectError(res, 409, 'EVENT_CODE_TAKEN');
  });

  it('on email returns 409 EMAIL_TAKEN (array or index-name target)', async () => {
    expectError(await request(appThrowing(p2002(['email']))).get('/boom'), 409, 'EMAIL_TAKEN');
    expectError(
      await request(appThrowing(p2002('users_email_key'))).get('/boom'),
      409,
      'EMAIL_TAKEN',
    );
  });

  it('on another target returns 500 INTERNAL_ERROR', async () => {
    const res = await request(appThrowing(p2002(['id']))).get('/boom');
    expectError(res, 500, 'INTERNAL_ERROR');
  });

  it('another Prisma error code returns 500 INTERNAL_ERROR', async () => {
    const error = new Prisma.PrismaClientKnownRequestError('Record not found', {
      code: 'P2025',
      clientVersion: Prisma.prismaVersion.client,
    });
    expectError(await request(appThrowing(error)).get('/boom'), 500, 'INTERNAL_ERROR');
  });
});

describe('other client errors are not 500s (review of T-P1.11)', () => {
  it('an unsupported JSON charset → 400 VALIDATION_ERROR on body', async () => {
    const res = await request(createApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json; charset=latin1')
      .send('{}');
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['body']);
  });

  it('an unsupported Content-Encoding → 400 VALIDATION_ERROR on body', async () => {
    const res = await request(createApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'br-unknown')
      .send('{}');
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('any other error carrying a 4xx status → 400 VALIDATION_ERROR, not 500', async () => {
    const error = Object.assign(new URIError('Failed to decode param'), { status: 400 });
    expectError(await request(appThrowing(error)).get('/boom'), 400, 'VALIDATION_ERROR');
  });

  it('hands over to Express when the response has already started', () => {
    const err = new Error('late');
    const res = { headersSent: true, status: vi.fn() };
    const next = vi.fn();
    errorHandler(err, {} as never, res as never, next);
    expect(next).toHaveBeenCalledWith(err);
    expect(res.status).not.toHaveBeenCalled();
  });
});
