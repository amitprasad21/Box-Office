import { useRef } from 'react';
import { AdminEventTable } from './AdminEventTable';
import { useAdminEvents } from './useAdminEvents';

const eventCount = (n: number) => `${n} ${n === 1 ? 'event' : 'events'}, including past`;

/** /admin/events: every event, past ones included, with create, edit, add seats and delete. */
export function AdminEventsPage() {
  const query = useAdminEvents();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const events = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages[0]?.total;

  return (
    <div className="mx-auto max-w-admin px-4 pt-8 pb-12 md:px-6 lg:pt-16">
      <div className="mb-8">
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
      {query.isSuccess && (
        <AdminEventTable
          events={events}
          onEdit={() => {}}
          onAddSeats={() => {}}
          onDelete={() => {}}
        />
      )}
    </div>
  );
}
