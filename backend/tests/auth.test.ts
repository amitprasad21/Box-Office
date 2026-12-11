import bcrypt from 'bcryptjs';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/db/prisma.js';
import { detailFields, expectError } from './helpers/expectError.js';
import { createAdmin, createUser, TEST_PASSWORD } from './helpers/factories.js';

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

/** A syntactically valid address of exactly `length` characters (64-char local part). */
function emailOfLength(length: number): string {
  const local = 'a'.repeat(64);
  let domain = '';
  let remaining = length - local.length - 1 - '.com'.length;
  while (remaining > 0) {
    const label = Math.min(63, remaining - (domain ? 1 : 0));
    domain += (domain ? '.' : '') + 'b'.repeat(label);
    remaining = length - local.length - 1 - '.com'.length - domain.length;
  }
  return `${local}@${domain}.com`;
}

describe('POST /api/auth/register: field validation (REQ-03, BR-16, BR-18)', () => {
  it.each([
    ['empty name', { name: '' }, 'name'],
    ['whitespace-only name', { name: '    ' }, 'name'],
    ['name over 100 characters', { name: 'n'.repeat(101) }, 'name'],
    ['missing name', { name: undefined }, 'name'],
    ['invalid email', { email: 'priya.example.com' }, 'email'],
    ['email over 254 characters', { email: emailOfLength(255) }, 'email'],
    ['non-string email', { email: 42 }, 'email'],
    ['role ADMIN', { role: 'ADMIN' }, 'role'],
    ['an unknown key', { nickname: 'P' }, 'nickname'],
  ])('%s → 400 on that field and no user created', async (_label, override, field) => {
    const res = await register({ ...validRegistration, ...override });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toContain(field);
    expect(await prisma.user.count()).toBe(0);
  });

  it.each([
    ['a 1-character name', { name: 'P' }],
    ['a 100-character name (after trimming)', { name: `  ${'n'.repeat(100)}  ` }],
    ['a 254-character email', { email: emailOfLength(254) }],
  ])('accepts %s', async (_label, override) => {
    const res = await register({ ...validRegistration, ...override });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
  });

  it('an empty body → 400 naming every required field', async () => {
    const res = await request(createApp()).post('/api/auth/register');
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res).sort()).toEqual(['email', 'name', 'password']);
  });
});

describe('POST /api/auth/register: password byte length (DEC-022, DEC-058)', () => {
  it.each([
    ['7 ASCII bytes', 'p'.repeat(7)],
    ['73 ASCII bytes', 'p'.repeat(73)],
    ['25 three-byte characters (75 bytes)', '€'.repeat(25)],
  ])('rejects %s on field password', async (_label, password) => {
    const res = await register({ ...validRegistration, password });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['password']);
    expect(await prisma.user.count()).toBe(0);
  });

  it.each([
    ['8 ASCII bytes', 'p'.repeat(8)],
    ['72 ASCII bytes', 'p'.repeat(72)],
    ['24 three-byte characters (72 bytes)', '€'.repeat(24)],
  ])('accepts %s', async (_label, password) => {
    const res = await register({ ...validRegistration, password });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
  });

  it('does not trim the password', async () => {
    const password = '  spaced pass  ';
    await register({ ...validRegistration, password });
    const user = await prisma.user.findFirstOrThrow();
    expect(await bcrypt.compare(password, user.passwordHash)).toBe(true);
  });
});

describe('POST /api/auth/register: duplicate email (BR-17, DEC-022)', () => {
  it('a second registration differing only in case and spaces → 409 EMAIL_TAKEN', async () => {
    expect((await register({ ...validRegistration, email: 'a@x.com' })).status).toBe(201);
    const res = await register({ ...validRegistration, email: 'A@X.com ' });
    expectError(res, 409, 'EMAIL_TAKEN');
    expect(await prisma.user.count()).toBe(1);
  });

  it('two parallel registrations with the same email → one 201, one 409, one row', async () => {
    const app = createApp();
    const send = () => request(app).post('/api/auth/register').send(validRegistration);
    const results = await Promise.all([send(), send()]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    const conflict = results.find((res) => res.status === 409)!;
    expectError(conflict, 409, 'EMAIL_TAKEN');
    expect(await prisma.user.count()).toBe(1);
  });
});

function login(body: object) {
  return request(createApp()).post('/api/auth/login').send(body);
}

describe('POST /api/auth/login: success (REQ-04, REQ-05)', () => {
  it('correct credentials → 200 { token, user } without passwordHash', async () => {
    const user = await createUser({ email: 'priya@example.com', name: 'Priya' });
    const res = await login({ email: 'priya@example.com', password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    const body = res.body as AuthBody;
    expect(body.user).toEqual({
      id: user.id,
      name: 'Priya',
      email: 'priya@example.com',
      role: 'USER',
    });
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    const payload = jwt.verify(body.token, env.JWT_SECRET, { algorithms: ['HS256'] }) as JwtPayload;
    expect(payload.sub).toBe(user.id);
    expect(payload.exp! - payload.iat!).toBe(86_400);
  });

  it('matches the email case-insensitively and ignores surrounding spaces', async () => {
    await createUser({ email: 'priya@example.com' });
    const res = await login({ email: '  PRIYA@Example.com ', password: TEST_PASSWORD });
    expect(res.status).toBe(200);
  });

  it('an admin logs in through the same endpoint and gets role ADMIN', async () => {
    await createAdmin({ email: 'admin@boxoffice.test' });
    const res = await login({ email: 'admin@boxoffice.test', password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    expect((res.body as AuthBody).user.role).toBe('ADMIN');
  });

  it.each([
    ['missing password', { email: 'priya@example.com' }, 'password'],
    ['empty password', { email: 'priya@example.com', password: '' }, 'password'],
    [
      '201-character password',
      { email: 'priya@example.com', password: 'p'.repeat(201) },
      'password',
    ],
    ['malformed email', { email: 'priya', password: TEST_PASSWORD }, 'email'],
    [
      'unknown key',
      { email: 'priya@example.com', password: TEST_PASSWORD, remember: true },
      'remember',
    ],
  ])('%s → 400 VALIDATION_ERROR on that field', async (_label, body, field) => {
    const res = await login(body);
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual([field]);
  });
});

describe('POST /api/auth/login: generic failure (BR-19, SEC-02, DEC-060)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('unknown email and wrong password give the identical 401 body', async () => {
    await createUser({ email: 'priya@example.com' });
    const wrongPassword = await login({ email: 'priya@example.com', password: 'Wrong-pass-1' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: 'Wrong-pass-1' });

    expectError(wrongPassword, 401, 'UNAUTHENTICATED');
    expect(wrongPassword.body).toEqual({
      error: { code: 'UNAUTHENTICATED', message: 'Invalid email or password.' },
    });
    expect(unknownEmail.status).toBe(wrongPassword.status);
    expect(unknownEmail.text).toBe(wrongPassword.text);
  });

  it('a 7-character password is not rejected by validation, only by credentials', async () => {
    await createUser({ email: 'priya@example.com' });
    const res = await login({ email: 'priya@example.com', password: 'short77' });
    expectError(res, 401, 'UNAUTHENTICATED');
  });

  it('an unknown email still runs one bcrypt.compare against a dummy hash', async () => {
    const compare = vi.spyOn(bcrypt, 'compare');
    const res = await login({ email: 'nobody@example.com', password: 'Wrong-pass-1' });
    expectError(res, 401, 'UNAUTHENTICATED');
    expect(compare).toHaveBeenCalledTimes(1);
    const [password, hash] = compare.mock.calls[0]!;
    expect(password).toBe('Wrong-pass-1');
    // Same work factor as real hashes, so both failure paths take the same time.
    const cost = String(env.bcryptCost).padStart(2, '0');
    expect(hash).toMatch(new RegExp(`^\\$2[aby]\\$${cost}\\$`));
  });
});
