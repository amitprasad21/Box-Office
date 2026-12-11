import type { Booking, Event, User } from '../lib/api';

// Reference users from API-SPECIFICATION §4.1.
export const priya: User = {
  id: '3f2b8c1e-6a4d-4e8b-9c21-7d5e0a9b1c34',
  name: 'Priya Sharma',
  email: 'priya.sharma@example.com',
  role: 'USER',
};

export const admin: User = {
  id: 'a1c9e7d2-0b3f-4c6a-8e15-2f7d9b4c6e81',
  name: 'Site Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
};

export const userAuth = { token: 'user-token', user: priya };
export const adminAuth = { token: 'admin-token', user: admin };

// Event A and its booking from API-SPECIFICATION §4.3 and §4.4 ("now" = 2026-12-11T10:15:30Z).
export const exampleNow = new Date('2026-12-11T10:15:30.000Z');

export const eventA: Event = {
  id: '8d4f2a6b-1c3e-4f5a-9b7d-0e2c4a6b8d10',
  code: 'MBL-MUM-2027',
  name: 'Monsoon Beats Live',
  venue: 'Bandra Kurla Arena, Mumbai',
  category: 'CONCERT',
  description: 'An evening of indie and fusion acts under the open sky.',
  imageUrl: 'https://images.example.com/events/monsoon-beats.jpg',
  startsAt: '2027-01-16T14:00:00.000Z',
  ticketPriceCents: 149900,
  capacity: 500,
  seatsAvailable: 500,
  createdAt: '2026-12-11T09:00:00.000Z',
  updatedAt: '2026-12-11T09:00:00.000Z',
};

/** An event with overrides; ids and codes stay unique when `n` differs. */
export function makeEvent(overrides: Partial<Event> = {}, n = 0): Event {
  return {
    ...eventA,
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    code: `EVT-${n}`,
    name: `Event ${n}`,
    ...overrides,
  };
}

export const bookingA: Booking = {
  id: 'c7e1a3b5-9d2f-4e6a-8b0c-1f3d5e7a9b24',
  tickets: 2,
  unitPriceCents: 149900,
  totalPriceCents: 299800,
  status: 'CONFIRMED',
  createdAt: '2026-12-11T10:15:30.000Z',
  cancelledAt: null,
  event: {
    id: eventA.id,
    code: eventA.code,
    name: eventA.name,
    venue: eventA.venue,
    startsAt: eventA.startsAt,
    isDeleted: false,
  },
};

/** A page envelope as GET /api/events returns it. */
export function pageOf(items: Event[], page = 1, total = items.length, pageSize = 12) {
  return { items, page, pageSize, total };
}
