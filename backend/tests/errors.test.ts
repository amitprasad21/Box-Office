import request from 'supertest';
import { describe, it } from 'vitest';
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
