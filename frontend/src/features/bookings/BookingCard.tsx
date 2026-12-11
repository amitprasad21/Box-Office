import type { Ref } from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import type { Booking } from '../../lib/api';
import { formatCount, formatDateTime, formatPrice } from '../../lib/format';
import { canCancel } from './cancelEligibility';

export interface BookingCardProps {
  booking: Booking;
  now?: Date;
  onCancel: (booking: Booking) => void;
  className?: string;
  /** The card's Cancel booking button, for returning focus after the dialog. */
  cancelButtonRef?: Ref<HTMLButtonElement>;
}

export function bookingHeadingId(id: string): string {
  return `booking-${id}-name`;
}

/** Why Cancel is not offered (SCREEN-SPECIFICATIONS §6.1); null when it is. */
function reasonText(booking: Booking, cancellable: boolean): string | null {
  if (cancellable) return null;
  if (booking.status === 'CANCELLED') {
    return booking.cancelledAt ? `Cancelled ${formatDateTime(booking.cancelledAt)}` : 'Cancelled';
  }
  return 'Event has started';
}

/** Booking ticket: vertical below md, stub on the right from md (DESIGN-SYSTEM §13.6). */
export function BookingCard({
  booking,
  now = new Date(),
  onCancel,
  className,
  cancelButtonRef,
}: BookingCardProps) {
  const { event } = booking;
  const headingId = bookingHeadingId(booking.id);
  const cancellable = canCancel(booking, now);
  const reason = reasonText(booking, cancellable);

  return (
    <li className={['ticket-wrap', className].filter(Boolean).join(' ')}>
      <article aria-labelledby={headingId} className="ticket ticket--vh flex flex-col md:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-2 p-4 pb-6 md:p-5 md:pr-8">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} tabIndex={-1} className="mr-1 font-display text-title-sm text-ink">
              {event.name}
            </h2>
            <Badge variant={booking.status === 'CONFIRMED' ? 'confirmed' : 'cancelled'} />
            {event.isDeleted && <Badge variant="eventRemoved" />}
          </div>
          {/* One line from sm; below it the date and venue stack, each with its icon. */}
          <p className="flex flex-col gap-2 text-body-sm text-ink-muted sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2 sm:gap-y-1">
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              {formatDateTime(event.startsAt)}
            </span>
            <span aria-hidden="true" className="max-sm:hidden">
              ·
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              {event.venue}
            </span>
          </p>
          <p className="flex flex-wrap items-baseline gap-x-6 gap-y-1 font-mono text-data-sm text-ink-muted">
            <span>
              {formatCount(booking.tickets)} {booking.tickets === 1 ? 'ticket' : 'tickets'} ×{' '}
              {formatPrice(booking.unitPriceCents)}
            </span>
            <span>{event.code}</span>
          </p>
          <p className="text-body-sm text-ink-muted">Booked {formatDateTime(booking.createdAt)}</p>
          {reason && <p className="text-body-sm text-ink-muted">{reason}</p>}
        </div>
        <div aria-hidden="true" className="ticket__perforation" />
        <div className="flex h-(--stub-size) shrink-0 flex-col justify-center gap-2 px-4 py-3 md:h-auto md:w-(--stub-size) md:justify-start md:py-5">
          <p className="flex items-baseline justify-between gap-3 md:flex-col md:items-start md:gap-0">
            <span className="text-label text-ink-muted">Total</span>
            <span className="font-mono text-data text-ink [overflow-wrap:anywhere]">
              {formatPrice(booking.totalPriceCents)}
            </span>
          </p>
          {cancellable && (
            <Button
              ref={cancelButtonRef}
              variant="secondary"
              size="sm"
              onClick={() => onCancel(booking)}
              className="w-full md:mt-2"
            >
              Cancel booking
            </Button>
          )}
        </div>
      </article>
    </li>
  );
}
