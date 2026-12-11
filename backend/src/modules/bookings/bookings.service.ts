import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { conflict, notFound, type AppError } from '../../errors/AppError.js';

/** The database clock, read once per transaction (DEC-056). */
async function dbNow(tx: Prisma.TransactionClient): Promise<Date> {
  const [row] = await tx.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
  if (!row) throw new Error('SELECT now() returned no row');
  return row.now;
}

const eventSummarySelect = {
  id: true,
  code: true,
  name: true,
  venue: true,
  startsAt: true,
  deletedAt: true,
} satisfies Prisma.EventSelect;

/**
 * Picks the error after the conditional decrement matched no row. It only chooses the
 * message, never whether a booking happens, so it needs no lock (INVENTORY 4.3).
 * Order: 404 → EVENT_STARTED → INSUFFICIENT_SEATS.
 */
async function diagnoseBookingFailure(
  tx: Prisma.TransactionClient,
  eventId: string,
  now: Date,
): Promise<AppError> {
  const event = await tx.event.findUnique({
    where: { id: eventId },
    select: { deletedAt: true, startsAt: true },
  });
  if (!event || event.deletedAt) return notFound('Event not found.');
  if (event.startsAt <= now) return conflict('EVENT_STARTED', 'This event has already started.');
  return conflict('INSUFFICIENT_SEATS', 'Not enough seats available.');
}

/**
 * Books tickets in one transaction: a conditional decrement guards seats, start time and
 * deletion in a single statement, then the booking row freezes the price (DEC-008, DEC-015).
 */
export async function bookTickets(userId: string, eventId: string, tickets: number) {
  return prisma.$transaction(async (tx) => {
    const now = await dbNow(tx);

    const { count } = await tx.event.updateMany({
      where: {
        id: eventId,
        deletedAt: null,
        startsAt: { gt: now },
        seatsAvailable: { gte: tickets },
      },
      data: { seatsAvailable: { decrement: tickets } },
    });
    if (count === 0) throw await diagnoseBookingFailure(tx, eventId, now); // rolls back

    // We hold the event row lock, so the price cannot change before commit.
    const { ticketPriceCents } = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { ticketPriceCents: true },
    });

    return tx.booking.create({
      data: {
        userId,
        eventId,
        tickets,
        unitPriceCents: ticketPriceCents,
        totalPriceCents: BigInt(ticketPriceCents) * BigInt(tickets), // BIGINT, max 10^12 (DEC-055)
        status: 'CONFIRMED',
      },
      include: { event: { select: eventSummarySelect } },
    });
  });
}

/** The caller's bookings, newest first; one query on the (userId, createdAt) index (DEC-063). */
export async function listMyBookings(userId: string) {
  return prisma.booking.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: { event: { select: eventSummarySelect } },
  });
}
