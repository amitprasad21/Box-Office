import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { errorOf, expectError } from './helpers/expectError.js';

const credentials = { email: 'nobody@example.com', password: 'Wrong-pass-1' };

describe('rate limiting on /api/auth/* (DEC-030, SEC-03)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('with the limiter enabled, the 11th auth request within a minute → 429 RATE_LIMITED', async () => {
    const app = createApp({ rateLimit: true });
    for (let i = 0; i < 10; i += 1) {
      const res = await request(app).post('/api/auth/login').send(credentials);
      expect(res.status).toBe(401);
    }
    const res = await request(app).post('/api/auth/register').send({});
    expectError(res, 429, 'RATE_LIMITED');
    expect(errorOf(res).message).toBe('Too many requests. Please try again in a minute.');
  });

  it('does not limit routes outside /api/auth', async () => {
    const app = createApp({ rateLimit: true });
    for (let i = 0; i < 12; i += 1) {
      const res = await request(app).get('/api/events');
      expect(res.status).not.toBe(429);
    }
  });

  it('is disabled by default in the test environment', async () => {
    const app = createApp();
    for (let i = 0; i < 12; i += 1) {
      const res = await request(app).post('/api/auth/login').send(credentials);
      expect(res.status).toBe(401);
    }
  });

  it('sets Express trust proxy only when TRUST_PROXY is set (DEC-060)', async () => {
    expect(createApp().get('trust proxy')).toBe(false);

    vi.stubEnv('TRUST_PROXY', '1');
    vi.resetModules();
    const { createApp: createProxiedApp } = await import('../src/app.js');
    expect(createProxiedApp().get('trust proxy')).toBe(1);
  });
});
