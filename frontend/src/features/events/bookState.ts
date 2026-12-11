import type { Event } from '../../lib/api';

export type BookState = 'BOOKABLE' | 'SOLD_OUT' | 'STARTED';

/**
 * What the Book button shows (SCREEN-SPECIFICATIONS §5.3). "Started" wins over "Sold out"
 * because it is the more permanent reason (DEC-061). A prediction only: the server decides.
 */
export function getBookState(
  event: Pick<Event, 'startsAt' | 'seatsAvailable'>,
  now: Date,
): BookState {
  if (new Date(event.startsAt).getTime() <= now.getTime()) return 'STARTED';
  if (event.seatsAvailable === 0) return 'SOLD_OUT';
  return 'BOOKABLE';
}
