import { expect } from 'vitest';
import { prisma } from '../../src/db/prisma.js';

/** Inventory invariant from INVENTORY-AND-CONCURRENCY section 9 (DEC-012, DEC-063). */
export async function expectInventoryInvariant(eventId: string): Promise<void> {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
  const { _sum } = await prisma.booking.aggregate({
    where: { eventId, status: 'CONFIRMED' },
    _sum: { tickets: true },
  });
  expect(event.seatsAvailable).toBeGreaterThanOrEqual(0);
  expect(event.seatsAvailable).toBeLessThanOrEqual(event.capacity);
  expect(event.capacity).toBeLessThanOrEqual(100_000);
  // The equation applies to non-deleted events only; a deleted event's seats are frozen.
  if (event.deletedAt === null) {
    expect(event.seatsAvailable).toBe(event.capacity - (_sum.tickets ?? 0));
  }
}
