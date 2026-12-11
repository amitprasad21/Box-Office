import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import type { Booking } from '../../lib/api';
import { formatCount } from '../../lib/format';
import { BookingCard, bookingHeadingId } from './BookingCard';
import { BookingCardSkeleton } from './BookingCardSkeleton';
import { CancelBookingDialog } from './CancelBookingDialog';
import { useMyBookings } from './useMyBookings';

const listClass = 'flex flex-col gap-6';

/** /bookings: the caller's bookings, newest first, with Cancel where eligible (§6). */
export function BookingsPage() {
  const query = useMyBookings();
  const { data, isPending, isFetching } = query;
  // Cards that replace the skeleton get the M6 reveal; cached data renders as is.
  const [reveal] = useState(isPending);

  // Cancel dialog host; a new session remounts the dialog with fresh state.
  const [cancelling, setCancelling] = useState<{ booking: Booking; session: number } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const headingRef = useRef<HTMLElement | null>(null);

  function openCancel(booking: Booking) {
    headingRef.current = document.getElementById(bookingHeadingId(booking.id));
    setCancelling((current) => ({ booking, session: (current?.session ?? 0) + 1 }));
    setCancelOpen(true);
  }

  let content;
  if (isPending) {
    content = (
      <div aria-busy="true">
        <p className="sr-only">Loading your bookings…</p>
        <ul role="list" className={listClass}>
          {Array.from({ length: 3 }, (_, i) => (
            <BookingCardSkeleton key={i} />
          ))}
        </ul>
      </div>
    );
  } else if (!data) {
    content = (
      <ErrorState
        title="We couldn't load your bookings."
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={isFetching}
      />
    );
  } else if (data.items.length === 0) {
    content = (
      <EmptyState
        title="You haven't booked anything yet."
        body="Browse upcoming events and book your first seats."
        action={
          <Link
            to="/events"
            className="inline-flex h-10 items-center rounded-sm bg-accent px-4 text-label text-on-accent no-underline hover:bg-accent-hover"
          >
            Browse events
          </Link>
        }
      />
    );
  } else {
    content = (
      <ul role="list" aria-busy={isFetching || undefined} className={`t-refetch ${listClass}`}>
        {data.items.map((booking) => (
          <BookingCard
            key={booking.id}
            booking={booking}
            onCancel={openCancel}
            className={reveal ? 'reveal-enter' : undefined}
          />
        ))}
      </ul>
    );
  }

  const count = data?.items.length ?? 0;
  return (
    <div className="mx-auto max-w-page px-4 pt-8 pb-12 md:px-6 lg:pt-16">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-6">
          <h1 className="font-display text-display-lg">My bookings</h1>
          <p className="text-body-sm text-ink-muted tabular">
            {count > 0 ? `${formatCount(count)} ${count === 1 ? 'booking' : 'bookings'}` : ''}
          </p>
        </div>
        {content}
      </div>
      {cancelling && (
        <CancelBookingDialog
          key={cancelling.session}
          booking={cancelling.booking}
          open={cancelOpen}
          onClose={() => setCancelOpen(false)}
          returnFocusRef={headingRef}
        />
      )}
    </div>
  );
}
