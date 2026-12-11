import type { Category } from '@prisma/client';

/** A demo event; `startsInDays` is relative to the seed run, so the data never goes stale. */
export interface DemoEvent {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsInDays: number;
  ticketPriceCents: number;
  capacity: number;
  description: string | null;
  imageUrl: string | null;
}

/** Upcoming, bookable events: all six categories, with and without image or description, one free. */
export const DEMO_EVENTS: readonly DemoEvent[] = [
  {
    code: 'DEMO-JAZZ',
    name: 'Midnight Jazz Session',
    venue: 'Blue Note Hall, Mumbai',
    category: 'CONCERT',
    startsInDays: 5,
    ticketPriceCents: 150_000,
    capacity: 120,
    description: 'An evening of modern jazz with a five-piece band.',
    imageUrl: 'https://picsum.photos/seed/box-office-jazz/800/450',
  },
  {
    code: 'DEMO-ROCK',
    name: 'Indie Rock Night',
    venue: 'Phoenix Arena, Bengaluru',
    category: 'CONCERT',
    startsInDays: 12,
    ticketPriceCents: 99_900,
    capacity: 300,
    description: null,
    imageUrl: null,
  },
  {
    code: 'DEMO-DEVCONF',
    name: 'Frontend Futures Conference',
    venue: 'Convention Centre, Pune',
    category: 'CONFERENCE',
    startsInDays: 20,
    ticketPriceCents: 450_000,
    capacity: 200,
    description: 'Talks on web platform features, accessibility and performance.',
    imageUrl: 'https://picsum.photos/seed/box-office-conf/800/450',
  },
  {
    code: 'DEMO-CRICKET',
    name: 'City Cricket Final',
    venue: 'Wankhede Stadium, Mumbai',
    category: 'SPORTS',
    startsInDays: 9,
    ticketPriceCents: 75_000,
    capacity: 500,
    description: 'The final of the inter-city T20 league.',
    imageUrl: null,
  },
  {
    code: 'DEMO-HAMLET',
    name: 'Hamlet',
    venue: 'Prithvi Theatre, Mumbai',
    category: 'THEATRE',
    startsInDays: 15,
    ticketPriceCents: 60_000,
    capacity: 80,
    description: null,
    imageUrl: 'https://picsum.photos/seed/box-office-hamlet/800/450',
  },
  {
    code: 'DEMO-STANDUP',
    name: 'Stand-up Saturday',
    venue: 'The Laugh Club, Delhi',
    category: 'COMEDY',
    startsInDays: 3,
    ticketPriceCents: 49_900,
    capacity: 60,
    description: 'Four comics, one mic, no topic off limits.',
    imageUrl: null,
  },
  {
    code: 'DEMO-MEETUP',
    name: 'Open Source Meetup',
    venue: 'Community Hub, Hyderabad',
    category: 'OTHER',
    startsInDays: 7,
    ticketPriceCents: 0,
    capacity: 40,
    description: 'Free entry. Lightning talks and pairing on first contributions.',
    imageUrl: null,
  },
  {
    code: 'DEMO-MARATHON',
    name: 'Sunrise Half Marathon',
    venue: 'Marine Drive, Mumbai',
    category: 'SPORTS',
    startsInDays: 30,
    ticketPriceCents: 120_000,
    capacity: 1000,
    description: null,
    imageUrl: 'https://picsum.photos/seed/box-office-run/800/450',
  },
];

/** Upcoming event whose seats are all held by the admin's CONFIRMED bookings (DEC-005). */
export const SOLD_OUT_EVENT: DemoEvent = {
  code: 'DEMO-SOLDOUT',
  name: 'Acoustic Evening (Sold Out)',
  venue: 'Courtyard Stage, Goa',
  category: 'CONCERT',
  startsInDays: 10,
  ticketPriceCents: 80_000,
  capacity: 6,
  description: 'An intimate unplugged set.',
  imageUrl: null,
};

/** Ticket counts of the bookings that sell out SOLD_OUT_EVENT; they sum to its capacity. */
export const SOLD_OUT_BOOKING_TICKETS: readonly number[] = [4, 2];

/** Already started; visible to the admin only with includePast=true (DEC-021). */
export const PAST_EVENT: DemoEvent = {
  code: 'DEMO-PAST',
  name: 'Last Season Gala',
  venue: 'Royal Opera House, Mumbai',
  category: 'THEATRE',
  startsInDays: -3,
  ticketPriceCents: 200_000,
  capacity: 150,
  description: null,
  imageUrl: null,
};
