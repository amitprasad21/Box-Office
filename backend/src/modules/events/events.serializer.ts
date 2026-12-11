import type { Event } from '@prisma/client';

/** The public event shape (API-SPECIFICATION 4.3); `deletedAt` is never returned (DEC-014). */
export interface EventDto {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Event['category'];
  description: string | null;
  imageUrl: string | null;
  startsAt: Date;
  ticketPriceCents: number;
  capacity: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Picks the public fields explicitly, so a new column is never leaked by accident. */
export function serializeEvent(event: Event): EventDto {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    description: event.description,
    imageUrl: event.imageUrl,
    startsAt: event.startsAt,
    ticketPriceCents: event.ticketPriceCents,
    capacity: event.capacity,
    seatsAvailable: event.seatsAvailable,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}
