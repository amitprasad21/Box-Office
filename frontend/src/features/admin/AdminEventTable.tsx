import { Armchair, Pencil, Trash2 } from 'lucide-react';
import type { Event } from '../../lib/api';
import { formatCount, formatDateTime, formatPrice } from '../../lib/format';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { adminEventStatus } from './eventStatus';

export interface AdminEventTableProps {
  events: Event[];
  /** Fixed clock for tests; defaults to the current time. */
  now?: Date;
  onEdit: (event: Event) => void;
  onAddSeats: (event: Event) => void;
  onDelete: (event: Event) => void;
}

/** id of a row's header cell, so the page can move focus to it after Load more. */
export const rowHeaderId = (event: Event) => `event-row-${event.id}`;

// One DOM structure at every width (RESPONSIVE §2.4): below md the header row is visually
// hidden, rows become blocks and each cell shows its label from data-label. The `/ ""`
// alternative text keeps screen readers from reading the label twice.
const cell = [
  'px-4 py-3 align-middle',
  'max-md:flex max-md:items-baseline max-md:justify-between max-md:gap-4 max-md:px-0 max-md:py-1.5',
  'max-md:before:shrink-0 max-md:before:text-label max-md:before:text-ink-muted',
  'max-md:before:[content:attr(data-label)_/_""]',
].join(' ');
const columnHeader = 'px-4 py-3 text-label text-ink font-semibold';
const categoryAtMd = 'md:max-lg:hidden'; // at md the category moves under the name

/** Admin table of events with status and row actions (DESIGN-SYSTEM §13.8). */
export function AdminEventTable({
  events,
  now = new Date(),
  onEdit,
  onAddSeats,
  onDelete,
}: AdminEventTableProps) {
  return (
    <table role="table" className="w-full border-collapse text-left max-md:block">
      <caption className="sr-only">Events, including past events</caption>
      <thead role="rowgroup" className="bg-sunken max-md:sr-only">
        <tr role="row">
          <th role="columnheader" scope="col" className={columnHeader}>
            Name / Code
          </th>
          <th role="columnheader" scope="col" className={columnHeader}>
            Starts
          </th>
          <th role="columnheader" scope="col" className={`${columnHeader} ${categoryAtMd}`}>
            Category
          </th>
          <th role="columnheader" scope="col" className={`${columnHeader} text-right`}>
            Price
          </th>
          <th role="columnheader" scope="col" className={`${columnHeader} text-right`}>
            Seats
          </th>
          <th role="columnheader" scope="col" className={columnHeader}>
            Status
          </th>
          <th role="columnheader" scope="col" className={columnHeader}>
            Actions
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup" className="max-md:flex max-md:flex-col max-md:gap-4">
        {events.map((event) => {
          const status = adminEventStatus(event, now);
          const started = status === 'started';
          return (
            <tr
              key={event.id}
              role="row"
              className="border-b border-line bg-surface hover:bg-sunken max-md:block max-md:rounded-md max-md:border max-md:p-4 max-md:hover:bg-surface"
            >
              <th
                role="rowheader"
                scope="row"
                id={rowHeaderId(event)}
                tabIndex={-1}
                className="min-h-13 px-4 py-3 align-middle font-normal max-md:block max-md:px-0 max-md:pt-0 max-md:pb-2"
              >
                <span className="block text-body font-semibold text-ink">{event.name}</span>
                <span className="block font-mono text-data-sm text-ink-muted">{event.code}</span>
                <span className="mt-1 hidden md:max-lg:block">
                  <Badge variant="category" category={event.category} />
                </span>
              </th>
              <td role="cell" data-label="Starts" className={`${cell} text-body-sm`}>
                <span>{formatDateTime(event.startsAt)}</span>
              </td>
              <td role="cell" data-label="Category" className={`${cell} ${categoryAtMd}`}>
                <Badge variant="category" category={event.category} />
              </td>
              <td role="cell" data-label="Price" className={`${cell} text-right`}>
                <span className="font-mono text-data">{formatPrice(event.ticketPriceCents)}</span>
              </td>
              <td role="cell" data-label="Seats" className={`${cell} text-right`}>
                <span className="font-mono text-data-sm whitespace-nowrap">
                  {formatCount(event.seatsAvailable)} / {formatCount(event.capacity)}
                </span>
              </td>
              <td role="cell" data-label="Status" className={cell}>
                <Badge variant={status} />
              </td>
              <td
                role="cell"
                data-label="Actions"
                className="px-4 py-3 align-middle max-md:block max-md:px-0 max-md:pt-3 max-md:pb-0"
              >
                <div className="flex flex-wrap items-center gap-2 max-md:[&>button]:h-11 xl:flex-nowrap">
                  {started ? (
                    <p className="text-body-sm text-ink-muted">Started events can't be edited.</p>
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(event)}
                        icon={<Pencil size={16} strokeWidth={1.75} aria-hidden="true" />}
                      >
                        Edit <span className="sr-only">{event.name}</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onAddSeats(event)}
                        icon={<Armchair size={16} strokeWidth={1.75} aria-hidden="true" />}
                      >
                        Add seats <span className="sr-only">{event.name}</span>
                      </Button>
                    </>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onDelete(event)}
                    icon={<Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />}
                  >
                    Delete <span className="sr-only">{event.name}</span>
                  </Button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
