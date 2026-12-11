import type { Event } from '../../lib/api';

export type AdminEventStatus = 'started' | 'soldOut' | 'upcoming';

/** Started wins over sold out (DEC-020, DEC-061); the server still decides on every write. */
export function adminEventStatus(event: Event, now: Date = new Date()): AdminEventStatus {
  if (new Date(event.startsAt).getTime() <= now.getTime()) return 'started';
  return event.seatsAvailable === 0 ? 'soldOut' : 'upcoming';
}
