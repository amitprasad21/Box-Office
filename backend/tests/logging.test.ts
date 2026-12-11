import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { createLogger, logger } from '../src/lib/logger.js';
import { expectError } from './helpers/expectError.js';
import { createUser, TEST_PASSWORD, tokenFor } from './helpers/factories.js';

/** An info-level logger whose JSON lines are kept in memory. */
function capturingLogger() {
  const lines: string[] = [];
  const log = createLogger({
    level: 'info',
    destination: { write: (line: string) => lines.push(line) },
  });
  return {
    log,
    lines,
    parsed: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

describe('logger configuration (DEC-047, SEC-14)', () => {
  it('redacts the Authorization header and any password or token field', () => {
    const { log, lines } = capturingLogger();
    log.info(
      {
        req: { headers: { authorization: 'Bearer abc.def.ghi' } },
        password: 'top-level-secret',
        body: { password: 'nested-secret', token: 'nested-token' },
        token: 'top-level-token',
      },
      'probe',
    );
    const line = lines.join('');
    expect(line).not.toMatch(
      /abc\.def\.ghi|top-level-secret|nested-secret|nested-token|top-level-token/,
    );
    expect(line.match(/\[Redacted\]/g)).toHaveLength(5);
  });

  it('redacts deeper password and token fields and any passwordHash', () => {
    const { log, lines } = capturingLogger();
    log.info(
      {
        passwordHash: 'top-level-hash',
        user: { passwordHash: 'nested-hash' },
        req: { body: { password: 'deep-secret', token: 'deep-token' } },
        err: { meta: { user: { passwordHash: 'deepest-hash' } } },
      },
      'probe',
    );
    const line = lines.join('');
    expect(line).not.toMatch(/top-level-hash|nested-hash|deep-secret|deep-token|deepest-hash/);
    expect(line.match(/\[Redacted\]/g)).toHaveLength(5);
  });

  it('is silent in the test environment', () => {
    expect(logger.level).toBe('silent');
  });
});

describe('request and error logging (SEC-13, SEC-14)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs one line per request with method, url and status but no credentials', async () => {
    const user = await createUser({ email: 'priya@example.com' });
    const token = tokenFor(user);
    const { log, lines, parsed } = capturingLogger();
    const res = await request(createApp({ logger: log }))
      .post('/api/auth/login')
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'priya@example.com', password: 'Wrong-pass-1' });
    expect(res.status).toBe(401);

    const all = lines.join('');
    expect(all).not.toContain('Wrong-pass-1');
    expect(all).not.toContain(token);
    expect(all).not.toContain('Bearer');
    const requestLine = parsed().find((entry) => entry.res !== undefined);
    expect(requestLine).toMatchObject({
      req: { method: 'POST', url: '/api/auth/login' },
      res: { statusCode: 401 },
    });
  });

  it('logs the path without the query string (SEC-14)', async () => {
    const user = await createUser();
    const { log, parsed } = capturingLogger();
    const res = await request(createApp({ logger: log }))
      .get('/api/events/search?name=private-term')
      .set('Authorization', `Bearer ${tokenFor(user)}`);
    expect(res.status).toBe(200);

    const requestLine = parsed().find((entry) => entry.res !== undefined);
    expect(requestLine).toMatchObject({ req: { method: 'GET', url: '/api/events/search' } });
    expect(JSON.stringify(parsed())).not.toContain('private-term');
  });

  it('logs the stack of a 500 server-side but never returns it', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockRejectedValueOnce(new Error('db exploded xyz'));
    const { log, lines, parsed } = capturingLogger();
    const res = await request(createApp({ logger: log }))
      .post('/api/auth/login')
      .send({ email: 'priya@example.com', password: TEST_PASSWORD });

    expectError(res, 500, 'INTERNAL_ERROR');
    expect(res.text).not.toMatch(/xyz|stack|at /);
    expect(lines.join('')).not.toContain(TEST_PASSWORD);
    const errorLine = parsed().find((entry) => entry.level === 50 && entry.err !== undefined);
    expect(errorLine).toBeDefined();
    const err = errorLine!.err as { message: string; stack: string };
    expect(err.message).toBe('db exploded xyz');
    expect(err.stack).toMatch(/\n\s+at /);
  });
});
