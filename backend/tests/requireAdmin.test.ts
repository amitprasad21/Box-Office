import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { prisma } from '../src/db/prisma.js';
import { authenticate } from '../src/middleware/authenticate.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { requireAdmin } from '../src/middleware/requireAdmin.js';
import { validate } from '../src/middleware/validate.js';
import { expectError } from './helpers/expectError.js';
import { authHeader, createAdmin, createUser } from './helpers/factories.js';

/** Throwaway admin route with the real chain: authenticate → requireAdmin → validate. */
function adminApp() {
  const app = express();
  app.use(express.json());
  app.post(
    '/admin',
    authenticate,
    requireAdmin,
    validate({ body: z.strictObject({ name: z.string().min(1) }) }),
    (_req, res) => {
      res.status(201).json({ ok: true });
    },
  );
  app.use(errorHandler);
  return app;
}

const validBody = { name: 'x' };

describe('requireAdmin (REQ-06, BR-27, DEC-029, SEC-06)', () => {
  it('a USER → 403 FORBIDDEN', async () => {
    const user = await createUser();
    const res = await request(adminApp()).post('/admin').set(authHeader(user)).send(validBody);
    expectError(res, 403, 'FORBIDDEN');
  });

  it('an ADMIN passes', async () => {
    const admin = await createAdmin();
    const res = await request(adminApp()).post('/admin').set(authHeader(admin)).send(validBody);
    expect(res.status).toBe(201);
  });

  it('an admin demoted in the database after the token was issued → 403', async () => {
    const admin = await createAdmin();
    const headers = authHeader(admin);
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'USER' } });
    const res = await request(adminApp()).post('/admin').set(headers).send(validBody);
    expectError(res, 403, 'FORBIDDEN');
  });

  it('a user promoted in the database passes with the same token', async () => {
    const user = await createUser();
    const headers = authHeader(user);
    await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
    const res = await request(adminApp()).post('/admin').set(headers).send(validBody);
    expect(res.status).toBe(201);
  });

  it('no token → 401, not 403 (check order)', async () => {
    const res = await request(adminApp()).post('/admin').send(validBody);
    expectError(res, 401, 'UNAUTHENTICATED');
  });

  it('a USER with an invalid body → 403, not 400 (check order, SEC-15)', async () => {
    const user = await createUser();
    const res = await request(adminApp()).post('/admin').set(authHeader(user)).send({ bad: 1 });
    expectError(res, 403, 'FORBIDDEN');
  });
});
