import { useEffect, useRef, useState } from 'react';
import { CircleAlert, CirclePlus, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import type { Event } from '../../lib/api';
import { AddSeatsDialog } from './AddSeatsDialog';
import { AdminEventTable, rowHeaderId } from './AdminEventTable';
import { DeleteEventDialog } from './DeleteEventDialog';
import { EventFormDialog } from './EventFormDialog';
import { useAdminEvents } from './useAdminEvents';

type DialogTarget = { kind: 'create' } | { kind: 'edit' | 'addSeats' | 'delete'; event: Event };

/** The dialog stays mounted while it closes so its animation and focus return can run. */
interface DialogHost {
  target: DialogTarget;
  open: boolean;
  /** Remounts the dialog on every opening, so each one starts with fresh state. */
  session: number;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const eventCount = (n: number) => `${plural(n, 'event', 'events')}, including past`;

/** Header + 6 rows shaped like the table (DESIGN-SYSTEM §13.8 loading state). */
function TableSkeleton() {
  return (
    <div aria-busy="true">
      <p className="sr-only">Loading events…</p>
      <div aria-hidden="true" className="flex flex-col">
        <div className="h-11 rounded-t-sm bg-sunken max-md:hidden" />
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="flex min-h-13 items-center gap-6 border-b border-line px-4 py-3 max-md:flex-col max-md:items-stretch max-md:gap-2 max-md:rounded-md max-md:border max-md:mb-4"
          >
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-6 w-48" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** /admin/events: every event, past ones included, with create, edit, add seats and delete. */
export function AdminEventsPage() {
  const query = useAdminEvents();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [announcement, setAnnouncement] = useState('');
  const pendingFocusId = useRef<string | null>(null);
  const [dialog, setDialog] = useState<DialogHost | null>(null);

  const openDialog = (target: DialogTarget) =>
    setDialog((current) => ({ target, open: true, session: (current?.session ?? 0) + 1 }));
  const closeDialog = () => setDialog((current) => current && { ...current, open: false });

  const events = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages[0]?.total;

  // After the last page loads, focus moves to its first new row (RESPONSIVE §4.7).
  useEffect(() => {
    if (!pendingFocusId.current) return;
    const target = document.getElementById(pendingFocusId.current);
    if (!target) return;
    pendingFocusId.current = null;
    target.focus();
  });

  async function loadMore() {
    const before = events.length;
    const result = await query.fetchNextPage();
    if (result.isError) return;
    const all = result.data?.pages.flatMap((page) => page.items) ?? [];
    const added = all.length - before;
    setAnnouncement(`${plural(added, 'more event', 'more events')} loaded.`);
    if (!result.hasNextPage && all[before]) pendingFocusId.current = rowHeaderId(all[before]);
  }

  const newEventButton = (
    <Button
      icon={<CirclePlus size={16} strokeWidth={1.75} aria-hidden="true" />}
      onClick={() => openDialog({ kind: 'create' })}
    >
      New event
    </Button>
  );

  let content;
  if (query.data && events.length > 0) {
    content = (
      <>
        <AdminEventTable
          events={events}
          onEdit={(event) => openDialog({ kind: 'edit', event })}
          onAddSeats={(event) => openDialog({ kind: 'addSeats', event })}
          onDelete={(event) => openDialog({ kind: 'delete', event })}
        />
        <div className="mt-8 flex flex-col items-center gap-3">
          {query.isFetchNextPageError && (
            <div role="alert" className="flex flex-col items-center gap-3 text-center">
              <p className="flex items-center gap-2 text-body-sm text-ink">
                <CircleAlert
                  size={16}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="text-danger"
                />
                Couldn't load more events.
              </p>
            </div>
          )}
          {query.hasNextPage ? (
            <Button
              variant="secondary"
              onClick={loadMore}
              pending={query.isFetchingNextPage}
              pendingLabel="Loading…"
              icon={
                query.isFetchNextPageError ? (
                  <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : undefined
              }
            >
              {query.isFetchNextPageError ? 'Try again' : 'Load more events'}
            </Button>
          ) : (
            <p className="text-body-sm text-ink-muted">All events are shown.</p>
          )}
        </div>
      </>
    );
  } else if (query.data) {
    content = (
      <EmptyState
        title="No events yet."
        body="Create your first event to open bookings."
        action={newEventButton}
      />
    );
  } else if (query.isError) {
    content = (
      <ErrorState
        title="We couldn't load events."
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  } else {
    content = <TableSkeleton />;
  }

  return (
    <div className="mx-auto max-w-admin px-4 pt-8 pb-12 md:px-6 lg:pt-16">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-display-lg focus:outline-none"
          >
            Manage events
          </h1>
          {total !== undefined && (
            <p className="mt-2 text-body text-ink-muted">{eventCount(total)}</p>
          )}
        </div>
        <div className="max-sm:[&>button]:w-full">{newEventButton}</div>
      </div>
      {content}
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {dialog?.target.kind === 'create' && (
        <EventFormDialog
          key={dialog.session}
          mode="create"
          open={dialog.open}
          onClose={closeDialog}
          returnFocusRef={headingRef}
        />
      )}
      {dialog?.target.kind === 'edit' && (
        <EventFormDialog
          key={dialog.session}
          mode="edit"
          event={dialog.target.event}
          open={dialog.open}
          onClose={closeDialog}
          returnFocusRef={headingRef}
        />
      )}
      {dialog?.target.kind === 'addSeats' && (
        <AddSeatsDialog
          key={dialog.session}
          event={dialog.target.event}
          open={dialog.open}
          onClose={closeDialog}
          returnFocusRef={headingRef}
        />
      )}
      {dialog?.target.kind === 'delete' && (
        <DeleteEventDialog
          key={dialog.session}
          event={dialog.target.event}
          open={dialog.open}
          onClose={closeDialog}
          returnFocusRef={headingRef}
        />
      )}
    </div>
  );
}
