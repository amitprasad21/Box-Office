import { describe, expect, it } from 'vitest';
import { prisma } from '../src/db/prisma.js';
import { createUpcomingEvent, createUser } from './helpers/factories.js';

// The CHECKs and FKs are a backstop under Zod and the conditional updates
// (DATABASE-DESIGN section 4). Each rejection must leave the row unchanged.

describe('database constraints (BR-10, DEC-012, DEC-055)', () => {
  it('rejects seatsAvailable above capacity', async () => {
    const event = await createUpcomingEvent({ capacity: 5 });
    await expect(
      prisma.event.update({ where: { id: event.id }, data: { seatsAvailable: 6 } }),
    ).rejects.toThrow(/events_seats_available_range_check/);
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toEqual(event);
  });

  it('rejects negative seatsAvailable', async () => {
    const event = await createUpcomingEvent({ capacity: 5 });
    await expect(
      prisma.event.update({ where: { id: event.id }, data: { seatsAvailable: -1 } }),
    ).rejects.toThrow(/events_seats_available_range_check/);
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toEqual(event);
  });

  it('rejects a negative ticket price', async () => {
    const event = await createUpcomingEvent();
    await expect(
      prisma.event.update({ where: { id: event.id }, data: { ticketPriceCents: -1 } }),
    ).rejects.toThrow(/events_ticket_price_non_negative_check/);
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toEqual(event);
  });

  it('rejects a booking with zero tickets', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent();
    await expect(
      prisma.booking.create({
        data: {
          userId: user.id,
          eventId: event.id,
          tickets: 0,
          unitPriceCents: 50_000,
          totalPriceCents: 0n,
        },
      }),
    ).rejects.toThrow(/bookings_tickets_positive_check/);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('rejects a hard delete of an event that has a booking (FK Restrict)', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent();
    await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: event.id,
        tickets: 1,
        unitPriceCents: 50_000,
        totalPriceCents: 50_000n,
      },
    });
    await expect(prisma.event.delete({ where: { id: event.id } })).rejects.toThrow();
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toEqual(event);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(1);
  });

  it('stores a totalPriceCents of 10^12 (DEC-055)', async () => {
    const user = await createUser();
    const event = await createUpcomingEvent({
      capacity: 100_000,
      ticketPriceCents: 10_000_000,
    });
    const booking = await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: event.id,
        tickets: 100_000,
        unitPriceCents: 10_000_000,
        totalPriceCents: 1_000_000_000_000n,
      },
    });
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stored.totalPriceCents).toBe(1_000_000_000_000n);
  });
});
