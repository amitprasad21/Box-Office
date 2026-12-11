import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

describe('security headers (SEC-10, DEC-032)', () => {
  it('responses carry helmet headers and no x-powered-by', async () => {
    const res = await request(createApp()).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers).not.toHaveProperty('x-powered-by');
  });

  it('error responses carry them too', async () => {
    const res = await request(createApp()).get('/api/nope');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers).not.toHaveProperty('x-powered-by');
  });
});

describe('CORS allowlist (SEC-09)', () => {
  const preflight = (origin: string) =>
    request(createApp())
      .options('/api/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization');

  it('a preflight from FRONTEND_ORIGIN is allowed', async () => {
    const res = await preflight(env.FRONTEND_ORIGIN);
    expect(res.status).toBeLessThan(300);
    expect(res.headers['access-control-allow-origin']).toBe(env.FRONTEND_ORIGIN);
    expect(res.headers['access-control-allow-headers']).toMatch(/authorization/i);
  });

  it('a preflight from another origin gets no allow-origin header', async () => {
    const res = await preflight('https://evil.example');
    expect(res.headers).not.toHaveProperty('access-control-allow-origin');
  });

  it('a simple request echoes only the allowed origin and never "*"', async () => {
    const allowed = await request(createApp())
      .get('/api/health')
      .set('Origin', env.FRONTEND_ORIGIN);
    expect(allowed.headers['access-control-allow-origin']).toBe(env.FRONTEND_ORIGIN);
    expect(allowed.headers).not.toHaveProperty('access-control-allow-credentials');
    const other = await request(createApp())
      .get('/api/health')
      .set('Origin', 'https://evil.example');
    expect(other.headers).not.toHaveProperty('access-control-allow-origin');
  });
});
