import type { Ref } from 'react';
import { Button } from '../../components/ui/Button';
import type { Event } from '../../lib/api';
import { getBookState, type BookState } from './bookState';

const LABELS: Record<BookState, string> = {
  BOOKABLE: 'Book',
  SOLD_OUT: 'Sold out',
  STARTED: 'Started',
};

export interface BookButtonProps {
  event: Pick<Event, 'startsAt' | 'seatsAvailable'>;
  /** The clock; defaults to the browser time at render (recomputed every render). */
  now?: Date;
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
}

/** Book, or a disabled button whose label is the reason (SCREEN-SPECIFICATIONS §5.3). */
export function BookButton({ event, now = new Date(), onClick, ref }: BookButtonProps) {
  const state = getBookState(event, now);
  return (
    <Button
      ref={ref}
      variant="primary"
      size="md"
      disabled={state !== 'BOOKABLE'}
      onClick={onClick}
      className="w-full sm:w-auto"
    >
      {LABELS[state]}
    </Button>
  );
}
