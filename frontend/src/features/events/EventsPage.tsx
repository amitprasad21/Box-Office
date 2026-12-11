import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Button } from '../../components/ui/Button';
import type { Event } from '../../lib/api';
import { formatCount } from '../../lib/format';
import { BookingDialog } from './BookingDialog';
import { EventCard } from './EventCard';
import { EventCardSkeleton } from './EventCardSkeleton';
import { EventFilters as FilterBar } from './EventFilters';
import { hasFilters, useEvents, type EventFilters } from './useEvents';

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const gridClass = 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

/** /events: result summary, card grid, Load more and the page states (SCREEN-SPECIFICATIONS §5). */
export function EventsPage() {
  const { isAdmin } = useAuth();
  const [filters, setFilters] = useState<EventFilters>({});
  // Bumped by "Clear filters" in the empty state so the filter form remounts blank.
  const [filterFormKey, setFilterFormKey] = useState(0);
  const query = useEvents(filters);
  const filtered = hasFilters(filters);

  function clearFilters() {
    setFilters({});
    setFilterFormKey((key) => key + 1);
  }
  const { data, isPending, isFetching, isFetchingNextPage, hasNextPage } = query;

  // Items that replace a visible skeleton get the M6 reveal; cached items render as is.
  const [revealFrom, setRevealFrom] = useState(() => (isPending ? 0 : Infinity));
  const [loadedMessage, setLoadedMessage] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);

  // On the last page, focus moves to the first new card (RESPONSIVE-AND-ACCESSIBILITY §4.7).
  useEffect(() => {
    if (focusId) document.getElementById(`event-${focusId}-name`)?.focus();
  }, [focusId]);

  const events = data?.pages.flatMap((page) => page.items) ?? [];

  // Booking dialog host. The dialog reads the event from the latest cache, so a refetch
  // after a 409 updates its seats; the snapshot covers an event that left the list.
  const [booking, setBooking] = useState<{ event: Event; session: number } | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const bookingFallbackRef = useRef<HTMLElement | null>(null);
  const bookingEvent = booking
    ? (events.find((event) => event.id === booking.event.id) ?? booking.event)
    : null;

  function openBooking(event: Event) {
    bookingFallbackRef.current = document.getElementById(`event-${event.id}-name`);
    setBooking((current) => ({ event, session: (current?.session ?? 0) + 1 }));
    setBookingOpen(true);
  }
  const total = data?.pages[0]?.total ?? 0;

  async function loadMore() {
    setRevealFrom(events.length);
    setLoadedMessage('');
    const result = await query.fetchNextPage();
    const pages = result.data?.pages;
    if (result.isError || !pages) return;
    const added = pages[pages.length - 1].items;
    setLoadedMessage(
      `${formatCount(added.length)} more ${plural(added.length, 'event', 'events')} loaded.`,
    );
    if (!result.hasNextPage && added[0]) setFocusId(added[0].id);
  }

  let content;
  if (isPending) {
    content = (
      <div aria-busy="true">
        <p className="sr-only">Loading events…</p>
        <ul role="list" className={gridClass}>
          {Array.from({ length: 6 }, (_, i) => (
            <EventCardSkeleton key={i} />
          ))}
        </ul>
      </div>
    );
  } else if (!data) {
    content = (
      <ErrorState
        title="We couldn't load events."
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={isFetching}
      />
    );
  } else if (events.length === 0 && filtered) {
    content = (
      <EmptyState
        title="No events match these filters."
        body="Try a wider date or price range, or clear the filters."
        action={
          <Button variant="secondary" onClick={clearFilters}>
            Clear filters
          </Button>
        }
      />
    );
  } else if (events.length === 0) {
    content = (
      <EmptyState
        title="No upcoming events yet."
        body={
          <>
            New events will appear here as soon as they're announced.
            {isAdmin && (
              <>
                {' '}
                <Link to="/admin/events" className="text-accent-ink underline hover:decoration-2">
                  Create an event
                </Link>
              </>
            )}
          </>
        }
      />
    );
  } else {
    const refetching = isFetching && !isFetchingNextPage;
    content = (
      <div className="flex flex-col gap-8">
        <ul role="list" aria-busy={refetching || undefined} className={`t-refetch ${gridClass}`}>
          {events.map((event, i) => (
            <EventCard
              key={event.id}
              event={event}
              onBook={openBooking}
              className={i >= revealFrom ? 'reveal-enter' : undefined}
            />
          ))}
          {isFetchingNextPage &&
            Array.from({ length: 3 }, (_, i) => <EventCardSkeleton key={`more-${i}`} />)}
        </ul>
        <div className="flex flex-col items-center gap-3">
          {query.isFetchNextPageError && !isFetchingNextPage ? (
            <div role="alert" className="flex flex-col items-center gap-3 text-center">
              <p className="text-body text-ink">Couldn't load more events.</p>
              <Button variant="secondary" onClick={() => void loadMore()}>
                Try again
              </Button>
            </div>
          ) : hasNextPage ? (
            <Button
              variant="secondary"
              pending={isFetchingNextPage}
              pendingLabel="Loading…"
              onClick={() => void loadMore()}
            >
              Load more events
            </Button>
          ) : (
            <p className="text-body-sm text-ink-muted">That's every upcoming event.</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-page px-4 pt-8 pb-12 md:px-6 lg:pt-16">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-6">
        <h1 className="font-display text-display-lg">Upcoming events</h1>
        <p aria-live="polite" className="text-body-sm text-ink-muted tabular">
          {data && events.length > 0
            ? `Showing ${formatCount(events.length)} of ${formatCount(total)} ${plural(total, 'event', 'events')}`
            : ''}
        </p>
      </div>
      <FilterBar
        key={filterFormKey}
        applied={filters}
        onSubmit={(next) => {
          setRevealFrom(Infinity);
          setFilters(next);
        }}
        onClear={() => setFilters({})}
        serverError={filtered ? query.error : null}
      />
      {content}
      {booking && bookingEvent && (
        <BookingDialog
          key={booking.session}
          event={bookingEvent}
          open={bookingOpen}
          onClose={() => setBookingOpen(false)}
          returnFocusRef={bookingFallbackRef}
        />
      )}
      <p aria-live="polite" className="sr-only">
        {loadedMessage}
      </p>
    </div>
  );
}
