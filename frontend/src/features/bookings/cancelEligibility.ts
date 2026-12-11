import type { Booking } from '../../lib/api';

/**
 * Whether to offer "Cancel booking" (SCREEN-SPECIFICATIONS §6.2): confirmed, the event not yet
 * started (allowed while now < startsAt, no buffer; BR-05, DEC-018) and not deleted
 * (DEC-057). A prediction only; the server can still refuse.
 */
export function canCancel(
  booking: Pick<Booking, 'status'> & { event: Pick<Booking['event'], 'startsAt' | 'isDeleted'> },
  now: Date,
): boolean {
  return (
    booking.status === 'CONFIRMED' &&
    new Date(booking.event.startsAt).getTime() > now.getTime() &&
    !booking.event.isDeleted
  );
}
