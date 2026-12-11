import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db/prisma.js';
import { runSeed } from '../prisma/seed.js';

const ADMIN_PASSWORD = 'Seed-Admin-Pass-1';
const credentials = { ADMIN_EMAIL: '  Admin@BoxOffice.Test ', ADMIN_PASSWORD };

async function rowCounts() {
  return {
    users: await prisma.user.count(),
    events: await prisma.event.count(),
    bookings: await prisma.booking.count(),
  };
}

const empty = { users: 0, events: 0, bookings: 0 };
const silent = () => undefined;

describe('runSeed: admin credentials (DEC-031)', () => {
  it.each([
    ['ADMIN_EMAIL', { ADMIN_PASSWORD }],
    ['ADMIN_EMAIL', { ADMIN_EMAIL: '   ', ADMIN_PASSWORD }],
    ['ADMIN_PASSWORD', { ADMIN_EMAIL: 'admin@boxoffice.test' }],
    ['ADMIN_PASSWORD', { ADMIN_EMAIL: 'admin@boxoffice.test', ADMIN_PASSWORD: '' }],
  ])('throws naming %s when it is missing, and writes nothing', async (name, env) => {
    await expect(runSeed(prisma, env, silent)).rejects.toThrow(name);
    expect(await rowCounts()).toEqual(empty);
  });

  it('rejects an invalid ADMIN_EMAIL without echoing it', async () => {
    const error = await runSeed(prisma, { ADMIN_EMAIL: 'not-an-email', ADMIN_PASSWORD }, silent)
      .then(() => null)
      .catch((e: unknown) => e as Error);
    expect(error?.message).toMatch(/ADMIN_EMAIL/);
    expect(error?.message).not.toContain('not-an-email');
    expect(await rowCounts()).toEqual(empty);
  });

  it.each([
    ['7 bytes', 'a'.repeat(7)],
    ['73 bytes', 'a'.repeat(73)],
    ['37 two-byte characters (74 bytes)', 'é'.repeat(37)],
  ])('throws for a password of %s (8-72 UTF-8 bytes, DEC-058)', async (_label, password) => {
    const error = await runSeed(
      prisma,
      { ADMIN_EMAIL: 'admin@boxoffice.test', ADMIN_PASSWORD: password },
      silent,
    )
      .then(() => null)
      .catch((e: unknown) => e as Error);
    expect(error?.message).toMatch(/ADMIN_PASSWORD/);
    expect(error?.message).not.toContain(password);
    expect(await rowCounts()).toEqual(empty);
  });

  it('creates the admin with role ADMIN, a trimmed lowercased email and a bcrypt hash', async () => {
    await runSeed(prisma, credentials, silent);
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' } });
    expect(admins).toHaveLength(1);
    const [admin] = admins;
    expect(admin?.email).toBe('admin@boxoffice.test');
    expect(admin?.passwordHash).not.toBe(ADMIN_PASSWORD);
    expect(await bcrypt.compare(ADMIN_PASSWORD, admin?.passwordHash ?? '')).toBe(true);
  });

  it('never logs the password', async () => {
    const log = vi.fn();
    const consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    try {
      await runSeed(prisma, credentials, log);
      const everything = JSON.stringify([log.mock.calls, ...consoleSpies.map((s) => s.mock.calls)]);
      expect(everything).not.toContain(ADMIN_PASSWORD);
    } finally {
      consoleSpies.forEach((spy) => spy.mockRestore());
    }
  });
});
