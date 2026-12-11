import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db/prisma.js';
import { runSeed } from '../prisma/seed.js';
import { dbNow } from './helpers/db.js';
import { expectInventoryInvariant } from './helpers/invariant.js';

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

describe('runSeed: demo events (REQ-18, REQ-20)', () => {
  const CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'COMEDY', 'OTHER'];

  async function upcoming() {
    const now = await dbNow();
    return prisma.event.findMany({ where: { startsAt: { gt: now }, deletedAt: null } });
  }

  it('creates about 8 bookable upcoming events across all six categories', async () => {
    await runSeed(prisma, credentials, silent);
    const bookable = (await upcoming()).filter((e) => e.seatsAvailable > 0);
    expect(bookable.length).toBeGreaterThanOrEqual(7);
    expect(bookable.length).toBeLessThanOrEqual(10);
    expect(new Set(bookable.map((e) => e.category))).toEqual(new Set(CATEGORIES));
    expect(bookable.some((e) => e.ticketPriceCents === 0)).toBe(true);
    expect(bookable.some((e) => e.imageUrl !== null)).toBe(true);
    expect(bookable.some((e) => e.imageUrl === null)).toBe(true);
    expect(bookable.some((e) => e.description !== null)).toBe(true);
    expect(bookable.some((e) => e.description === null)).toBe(true);
    for (const event of bookable) {
      expect(event.code).toMatch(/^[A-Z0-9-]{3,20}$/);
      expect(event.seatsAvailable).toBe(event.capacity);
    }
  });

  it('creates one sold-out upcoming event held by real CONFIRMED admin bookings', async () => {
    const { admin } = await runSeed(prisma, credentials, silent);
    const soldOut = (await upcoming()).filter((e) => e.seatsAvailable === 0);
    expect(soldOut).toHaveLength(1);
    const [event] = soldOut;
    const bookings = await prisma.booking.findMany({ where: { eventId: event?.id } });
    expect(bookings.length).toBeGreaterThan(0);
    for (const booking of bookings) {
      expect(booking.userId).toBe(admin.id);
      expect(booking.status).toBe('CONFIRMED');
      expect(booking.unitPriceCents).toBe(event?.ticketPriceCents);
      expect(booking.totalPriceCents).toBe(BigInt(booking.unitPriceCents * booking.tickets));
    }
    await expectInventoryInvariant(event?.id ?? '');
  });

  it('creates one past event', async () => {
    await runSeed(prisma, credentials, silent);
    const now = await dbNow();
    expect(await prisma.event.count({ where: { startsAt: { lte: now } } })).toBe(1);
  });

  it('is idempotent: one admin, the same events, seat counts not reset', async () => {
    await runSeed(prisma, credentials, silent);
    const first = await prisma.event.findMany({ orderBy: { code: 'asc' } });
    const bookingsBefore = await prisma.booking.count();

    // Simulate activity between runs: a seat is taken on a demo event.
    const target = first.find((e) => e.seatsAvailable > 1);
    await prisma.event.update({
      where: { id: target?.id },
      data: { seatsAvailable: { decrement: 1 } },
    });

    await runSeed(prisma, credentials, silent);
    const second = await prisma.event.findMany({ orderBy: { code: 'asc' } });

    expect(await prisma.user.count({ where: { role: 'ADMIN' } })).toBe(1);
    expect(await prisma.user.count()).toBe(1);
    expect(second.map((e) => e.id)).toEqual(first.map((e) => e.id));
    expect(second.find((e) => e.id === target?.id)?.seatsAvailable).toBe(
      (target?.seatsAvailable ?? 0) - 1,
    );
    expect(await prisma.booking.count()).toBe(bookingsBefore);
  });
});
