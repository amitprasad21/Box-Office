import request from 'supertest';
import { describe, it } from 'vitest';
import { createApp } from '../src/app.js';
import { expectError } from './helpers/expectError.js';

describe('/api/events routing (DEC-058)', () => {
  it('returns 404 NOT_FOUND, not 401, for an unknown method or path without a token', async () => {
    const app = createApp();
    expectError(await request(app).patch('/api/events'), 404, 'NOT_FOUND');
    expectError(await request(app).get('/api/events/a/b/c'), 404, 'NOT_FOUND');
  });
});
