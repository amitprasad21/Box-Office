import type { Booking, BookingStatus, Event } from '@prisma/client';

type EventSummary = Pick<Event, 'id' | 'code' | 'name' | 'venue' | 'startsAt' | 'deletedAt'>;

/** A booking row with the event summary selected by the bookings service. */
export type BookingWithEvent = Booking & { event: EventSummary };

/** The public booking shape (API-SPECIFICATION 4.4); no userId, no deletedAt. */
export interface BookingDto {
  id: string;
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: number;
  status: BookingStatus;
  createdAt: Date;
  cancelledAt: Date | null;
  event: Omit<EventSummary, 'deletedAt'> & { isDeleted: boolean };
}

/**
 * BIGINT totals become JSON numbers (max 10^12 < 2^53, DEC-055); a BigInt would make
 * res.json throw. deletedAt is exposed only as event.isDeleted (DEC-014).
 */
export function toBookingDto(booking: BookingWithEvent): BookingDto {
  const { event } = booking;
  return {
    id: booking.id,
    tickets: booking.tickets,
    unitPriceCents: booking.unitPriceCents,
    totalPriceCents: Number(booking.totalPriceCents),
    status: booking.status,
    createdAt: booking.createdAt,
    cancelledAt: booking.cancelledAt,
    event: {
      id: event.id,
      code: event.code,
      name: event.name,
      venue: event.venue,
      startsAt: event.startsAt,
      isDeleted: event.deletedAt !== null,
    },
  };
}
