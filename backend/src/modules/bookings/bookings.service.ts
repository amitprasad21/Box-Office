import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { conflict, forbidden, notFound, type AppError } from '../../errors/AppError.js';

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

/**
 * Cancels a booking and restores its seats in one transaction (BR-05). Every transaction
 * that touches both tables locks the event row before any booking row (DEC-056).
 */
export async function cancelBooking(userId: string, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { userId: true, eventId: true, tickets: true },
  });
  if (!booking) throw notFound('Booking not found.');
  // Ownership before state (DEC-059); admins get 403 too (DEC-032). userId never changes.
  if (booking.userId !== userId) throw forbidden('You can only cancel your own bookings.');

  return prisma.$transaction(async (tx) => {
    const now = await dbNow(tx);

    // 1. Lock the event row first with a no-op update (seatsAvailable = seatsAvailable).
    await tx.event.update({
      where: { id: booking.eventId },
      data: { seatsAvailable: { increment: 0 } },
    });

    // 2. The guard and the write are one statement.
    const { count } = await tx.booking.updateMany({
      where: { id: bookingId, status: 'CONFIRMED', event: { startsAt: { gt: now } } },
      data: { status: 'CANCELLED', cancelledAt: now },
    });
    if (count === 0) {
      // Re-read only to choose the message; the guarded update already decided (INVENTORY 5.2).
      const current = await tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        select: { status: true },
      });
      throw current.status === 'CANCELLED'
        ? conflict('ALREADY_CANCELLED', 'This booking is already cancelled.')
        : conflict('EVENT_STARTED', 'This event has already started.');
    }

    // 3. Restore the seats in the same transaction.
    await tx.event.update({
      where: { id: booking.eventId },
      data: { seatsAvailable: { increment: booking.tickets } },
    });

    return tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { event: { select: eventSummarySelect } },
    });
  });
}
