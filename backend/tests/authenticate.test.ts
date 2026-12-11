import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { prisma } from '../src/db/prisma.js';
import { authenticate } from '../src/middleware/authenticate.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { expectError } from './helpers/expectError.js';
import { createUser, tokenFor } from './helpers/factories.js';

/** Throwaway protected route that echoes req.user (replaced by real routes later). */
function protectedApp() {
  const app = express();
  app.get('/protected', authenticate, (req, res) => {
    res.json({ user: req.user });
  });
  app.use(errorHandler);
  return app;
}

function getWith(authorization?: string) {
  const req = request(protectedApp()).get('/protected');
  return authorization === undefined ? req : req.set('Authorization', authorization);
}

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('authenticate: rejected tokens (SEC-07, DEC-009)', () => {
  it('no Authorization header → 401', async () => {
    expectError(await getWith(), 401, 'UNAUTHENTICATED');
  });

  it('a Basic scheme → 401', async () => {
    expectError(await getWith('Basic dXNlcjpwYXNz'), 401, 'UNAUTHENTICATED');
  });

  it('a malformed Bearer header or garbage token → 401', async () => {
    const user = await createUser();
    expectError(await getWith('Bearer'), 401, 'UNAUTHENTICATED');
    expectError(await getWith(`Bearer  ${tokenFor(user)}`), 401, 'UNAUTHENTICATED');
    expectError(await getWith('Bearer not.a.jwt'), 401, 'UNAUTHENTICATED');
  });

  it('a token signed with another secret → 401', async () => {
    const user = await createUser();
    const forged = jwt.sign({ sub: user.id }, 'x'.repeat(40), { algorithm: 'HS256' });
    expectError(await getWith(`Bearer ${forged}`), 401, 'UNAUTHENTICATED');
  });

  it('an expired token → 401', async () => {
    const user = await createUser();
    const expired = jwt.sign(
      { sub: user.id, exp: Math.floor(Date.now() / 1000) - 60 },
      env.JWT_SECRET,
      { algorithm: 'HS256' },
    );
    expectError(await getWith(`Bearer ${expired}`), 401, 'UNAUTHENTICATED');
  });

  it('an unsigned alg "none" token → 401', async () => {
    const user = await createUser();
    const unsigned = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: user.id })}.`;
    expectError(await getWith(`Bearer ${unsigned}`), 401, 'UNAUTHENTICATED');
  });

  it('a validly signed token without a UUID sub → 401, not 500', async () => {
    const noSub = jwt.sign({ name: 'x' }, env.JWT_SECRET, { algorithm: 'HS256' });
    const badSub = jwt.sign({ sub: 'not-a-uuid' }, env.JWT_SECRET, { algorithm: 'HS256' });
    expectError(await getWith(`Bearer ${noSub}`), 401, 'UNAUTHENTICATED');
    expectError(await getWith(`Bearer ${badSub}`), 401, 'UNAUTHENTICATED');
  });

  it('a valid token is let through', async () => {
    const user = await createUser();
    const res = await getWith(`Bearer ${tokenFor(user)}`);
    expect(res.status).toBe(200);
  });
});

describe('authenticate: user loaded per request (BR-27, DEC-029)', () => {
  it('a valid token for a user deleted from the database → 401', async () => {
    const user = await createUser();
    const token = tokenFor(user);
    await prisma.user.delete({ where: { id: user.id } });
    expectError(await getWith(`Bearer ${token}`), 401, 'UNAUTHENTICATED');
  });

  it('a valid token sets req.user = { id, name, email, role } from the database', async () => {
    const user = await createUser({ name: 'Priya', email: 'priya@example.com' });
    const token = tokenFor(user);
    await prisma.user.update({ where: { id: user.id }, data: { name: 'Priya S', role: 'ADMIN' } });
    const res = await getWith(`Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: { id: user.id, name: 'Priya S', email: 'priya@example.com', role: 'ADMIN' },
    });
  });
});

describe('authenticate: tokens must expire (review of T-P1.11)', () => {
  it('a correctly signed token without exp → 401', async () => {
    const user = await createUser();
    const forever = jwt.sign({ sub: user.id }, env.JWT_SECRET, { algorithm: 'HS256' });
    expectError(await getWith(`Bearer ${forever}`), 401, 'UNAUTHENTICATED');
  });
});
