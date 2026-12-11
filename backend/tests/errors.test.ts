import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { expectError } from './helpers/expectError.js';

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
    expect(res.body.error.message).toBe('Request body is not valid JSON.');
    expect(res.body.error.details).toEqual([{ field: 'body', message: 'Malformed JSON.' }]);
  });

  it('a body over 100 kB returns 400 VALIDATION_ERROR, not 413', async () => {
    const res = await request(createApp())
      .post('/api/nope')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(101 * 1024) }));
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([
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
