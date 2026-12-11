import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

const SECRET = 'a'.repeat(32);

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/event_booking?schema=public',
  JWT_SECRET: SECRET,
  FRONTEND_ORIGIN: 'http://localhost:5173',
};

function errorOf(fn: () => unknown): Error {
  try {
    fn();
  } catch (error) {
    return error as Error;
  }
  throw new Error('expected parseEnv to throw');
}

describe('parseEnv', () => {
  it('accepts a valid environment', () => {
    const env = parseEnv(valid);
    expect(env.DATABASE_URL).toBe(valid.DATABASE_URL);
    expect(env.JWT_SECRET).toBe(SECRET);
    expect(env.FRONTEND_ORIGIN).toBe('http://localhost:5173');
  });

  it('rejects a JWT_SECRET shorter than 32 characters', () => {
    const error = errorOf(() => parseEnv({ ...valid, JWT_SECRET: 'b'.repeat(31) }));
    expect(error.message).toMatch(/JWT_SECRET/);
  });

  it('rejects a missing DATABASE_URL', () => {
    const { DATABASE_URL: _omit, ...rest } = valid;
    const error = errorOf(() => parseEnv(rest));
    expect(error.message).toMatch(/DATABASE_URL/);
  });

  it('rejects a missing FRONTEND_ORIGIN', () => {
    const { FRONTEND_ORIGIN: _omit, ...rest } = valid;
    expect(errorOf(() => parseEnv(rest)).message).toMatch(/FRONTEND_ORIGIN/);
  });

  it('strips trailing slashes from FRONTEND_ORIGIN so it matches the browser Origin', () => {
    expect(
      parseEnv({ ...valid, FRONTEND_ORIGIN: 'https://box-office.example.com/' }).FRONTEND_ORIGIN,
    ).toBe('https://box-office.example.com');
    expect(parseEnv({ ...valid, FRONTEND_ORIGIN: 'http://localhost:5173//' }).FRONTEND_ORIGIN).toBe(
      'http://localhost:5173',
    );
  });

  it('names the variable but never its value in the error message', () => {
    const secret = 'short-secret-value-xyz';
    const error = errorOf(() =>
      parseEnv({ ...valid, JWT_SECRET: secret, NODE_ENV: 'staging-value-xyz' }),
    );
    expect(error.message).toMatch(/JWT_SECRET/);
    expect(error.message).toMatch(/NODE_ENV/);
    expect(error.message).not.toContain(secret);
    expect(error.message).not.toContain('staging-value-xyz');
  });

  it('defaults NODE_ENV to development', () => {
    expect(parseEnv(valid).NODE_ENV).toBe('development');
  });

  it('derives bcryptCost 4 in test and 12 otherwise (DEC-060)', () => {
    expect(parseEnv({ ...valid, NODE_ENV: 'test' }).bcryptCost).toBe(4);
    expect(parseEnv({ ...valid, NODE_ENV: 'development' }).bcryptCost).toBe(12);
    expect(parseEnv({ ...valid, NODE_ENV: 'production' }).bcryptCost).toBe(12);
  });

  it('derives rateLimitEnabled false in test and true otherwise', () => {
    expect(parseEnv({ ...valid, NODE_ENV: 'test' }).rateLimitEnabled).toBe(false);
    expect(parseEnv({ ...valid, NODE_ENV: 'production' }).rateLimitEnabled).toBe(true);
  });

  it('parses TRUST_PROXY, off by default', () => {
    expect(parseEnv(valid).TRUST_PROXY).toBe(false);
    expect(parseEnv({ ...valid, TRUST_PROXY: '' }).TRUST_PROXY).toBe(false);
    expect(parseEnv({ ...valid, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    expect(errorOf(() => parseEnv({ ...valid, TRUST_PROXY: 'yes' })).message).toMatch(
      /TRUST_PROXY/,
    );
  });

  it('parses PORT with a default of 4000', () => {
    expect(parseEnv(valid).PORT).toBe(4000);
    expect(parseEnv({ ...valid, PORT: '5050' }).PORT).toBe(5050);
    expect(errorOf(() => parseEnv({ ...valid, PORT: 'abc' })).message).toMatch(/PORT/);
  });

  it('returns a frozen object', () => {
    expect(Object.isFrozen(parseEnv(valid))).toBe(true);
  });
});
