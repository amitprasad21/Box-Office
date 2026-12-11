import bcrypt from 'bcryptjs';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/db/prisma.js';

interface AuthBody {
  token: string;
  user: { id: string; name: string; email: string; role: string };
}

const validRegistration = {
  name: 'Priya Sharma',
  email: 'Priya.Sharma@example.com',
  password: 'Monsoon#2027',
};

function register(body: object = validRegistration) {
  return request(createApp()).post('/api/auth/register').send(body);
}

describe('POST /api/auth/register: happy path (REQ-03, REQ-05)', () => {
  it('returns 201 { token, user } with role USER and the email lowercased', async () => {
    const res = await register();
    expect(res.status).toBe(201);
    const body = res.body as AuthBody;
    expect(Object.keys(body).sort()).toEqual(['token', 'user']);
    expect(body.user).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
      name: 'Priya Sharma',
      email: 'priya.sharma@example.com',
      role: 'USER',
    });
  });

  it('never returns passwordHash anywhere in the body', async () => {
    const res = await register();
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('stores the email trimmed and lowercased, and a bcrypt hash that verifies', async () => {
    await register({ ...validRegistration, email: '  Priya.Sharma@Example.COM ' });
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: 'priya.sharma@example.com' },
    });
    expect(user.role).toBe('USER');
    expect(user.passwordHash).not.toBe(validRegistration.password);
    expect(user.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(await bcrypt.compare(validRegistration.password, user.passwordHash)).toBe(true);
  });

  it('returns an HS256 token with only sub, iat and exp, expiring 24 h after issue (DEC-009, DEC-025)', async () => {
    const res = await register();
    const body = res.body as AuthBody;
    const decoded = jwt.verify(body.token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      complete: true,
    });
    expect(decoded.header.alg).toBe('HS256');
    const payload = decoded.payload as JwtPayload;
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'sub']);
    expect(payload.sub).toBe(body.user.id);
    expect(payload.exp! - payload.iat!).toBe(86_400);
  });
});
