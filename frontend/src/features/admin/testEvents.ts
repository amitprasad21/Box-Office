import type { Event, Page } from '../../lib/api';

// Admin test events. Upcoming dates are far in the future and started ones in the past, so
// the tests do not depend on today's date.
export const arijit: Event = {
  id: '8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10',
  code: 'ARJ-24',
  name: 'Arijit Live',
  venue: 'Bandra Kurla Arena, Mumbai',
  category: 'CONCERT',
  description: 'An evening of film songs.',
  imageUrl: 'https://images.example.com/events/arijit.jpg',
  startsAt: '2099-03-14T14:00:00.000Z',
  ticketPriceCents: 149900,
  capacity: 200,
  seatsAvailable: 34,
  createdAt: '2026-12-11T09:00:00.000Z',
  updatedAt: '2026-12-11T09:00:00.000Z',
};

export const derby: Event = {
  ...arijit,
  id: 'e2a4c6d8-3b5f-4a7c-9e1d-6f8b0a2c4e57',
  code: 'DRB-FINAL',
  name: 'Derby Final',
  venue: 'Salt Lake Stadium, Kolkata',
  category: 'SPORTS',
  description: null,
  imageUrl: null,
  startsAt: '2099-04-20T13:30:00.000Z',
  ticketPriceCents: 90000,
  capacity: 500,
  seatsAvailable: 0,
};

export const techSummit: Event = {
  ...arijit,
  id: '5b7d9f13-2c4e-4a6b-8d0f-1e3a5c7b9d42',
  code: 'TSM-26',
  name: 'Tech Summit',
  venue: 'BIEC, Bengaluru',
  category: 'CONFERENCE',
  startsAt: '2020-12-02T12:30:00.000Z',
  ticketPriceCents: 250000,
  capacity: 300,
  seatsAvailable: 0,
};

export function eventPage(items: Event[], page = 1, total = items.length): Page<Event> {
  return { items, page, pageSize: 50, total };
}
