import { useState } from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import type { Category, Event } from '../../lib/api';
import { CATEGORY_LABELS } from '../../lib/categories';
import { formatCount, formatDateTime, formatPrice } from '../../lib/format';
import { BookButton } from './BookButton';

export interface EventCardProps {
  event: Event;
  now?: Date;
  onBook: (event: Event) => void;
  /** Extra classes for the list item, e.g. the M6 reveal. */
  className?: string;
}

const placeholderClass: Record<Category, string> = {
  CONCERT: 'bg-cat-concert-bg text-cat-concert',
  CONFERENCE: 'bg-cat-conference-bg text-cat-conference',
  SPORTS: 'bg-cat-sports-bg text-cat-sports',
  THEATRE: 'bg-cat-theatre-bg text-cat-theatre',
  COMEDY: 'bg-cat-comedy-bg text-cat-comedy',
  OTHER: 'bg-cat-other-bg text-cat-other',
};

/** "{n} of {capacity} seats left"; 1–10 → "Only {n} seats left"; 0 → "Sold out" (§5.2). */
function SeatsLine({ seats, capacity }: { seats: number; capacity: number }) {
  if (seats === 0) return <p className="font-mono text-data-sm text-ink-muted">Sold out</p>;
  if (seats <= 10) {
    return (
      <p className="font-mono text-data-sm text-warning">
        Only {formatCount(seats)} {seats === 1 ? 'seat' : 'seats'} left
      </p>
    );
  }
  return (
    <p className="font-mono text-data-sm text-ink-muted">
      {formatCount(seats)} of {formatCount(capacity)} seats left
    </p>
  );
}

/** Poster: the event image, or the category placeholder when absent or broken (DEC-004). */
function Poster({ event }: { event: Event }) {
  const [broken, setBroken] = useState(false);
  const showImage = event.imageUrl && !broken;
  return (
    // The stock fill sits behind the image too, so a slow or blank image never shows white.
    <div
      className={`relative aspect-[16/10] overflow-hidden rounded-t-md ${placeholderClass[event.category]}`}
    >
      {showImage ? (
        <img
          src={event.imageUrl ?? undefined}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          className="size-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex size-full items-end p-4 font-display text-display-md"
        >
          {CATEGORY_LABELS[event.category]}
        </div>
      )}
      <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <Badge variant="category" category={event.category} />
        {event.seatsAvailable === 0 && <Badge variant="soldOut" />}
      </div>
    </div>
  );
}

/** Event card with the vertical ticket-stub motif (DESIGN-SYSTEM §13.6, §12). */
export function EventCard({ event, now, onBook, className }: EventCardProps) {
  const nameId = `event-${event.id}-name`;
  return (
    <li className={['ticket-wrap', className].filter(Boolean).join(' ')}>
      <article aria-labelledby={nameId} className="ticket ticket--v flex h-full flex-col">
        <Poster event={event} />
        <div className="flex flex-1 flex-col gap-2 p-4 pb-6">
          <h2 id={nameId} tabIndex={-1} className="font-display text-title text-ink line-clamp-2">
            {event.name}
          </h2>
          <p className="flex items-center gap-2 text-body-sm text-ink-muted">
            <CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
            {formatDateTime(event.startsAt)}
          </p>
          <p className="flex items-center gap-2 text-body-sm text-ink-muted">
            <MapPin size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
            <span className="truncate" title={event.venue}>
              {event.venue}
            </span>
          </p>
        </div>
        <div aria-hidden="true" className="ticket__perforation" />
        <div className="flex h-(--stub-size) flex-col justify-center gap-2 px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-mono text-data text-ink">{formatPrice(event.ticketPriceCents)}</p>
            <p className="font-mono text-data-sm text-ink-muted">{event.code}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <SeatsLine seats={event.seatsAvailable} capacity={event.capacity} />
            <BookButton event={event} now={now} onClick={() => onBook(event)} />
          </div>
        </div>
      </article>
    </li>
  );
}
