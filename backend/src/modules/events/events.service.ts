import type { Event } from '@prisma/client';
import { dbNow } from '../../db/dbNow.js';
import { prisma } from '../../db/prisma.js';
import { validationError } from '../../errors/AppError.js';
import type { CreateEventInput, ListEventsQuery } from './events.schemas.js';

const pastStartsAt = () =>
  validationError('Request validation failed.', [
    { field: 'startsAt', message: 'Must be in the future.' },
  ]);

/** Creates an event with every seat available (BR-11, DEC-012); startsAt must be future (BR-06). */
export async function createEvent(input: CreateEventInput): Promise<Event> {
  const now = await dbNow();
  if (input.startsAt <= now) throw pastStartsAt();
  return prisma.event.create({ data: { ...input, seatsAvailable: input.capacity } });
}

export interface EventPage {
  items: Event[];
  page: number;
  pageSize: number;
  total: number;
}

/** Upcoming, non-deleted events by startsAt ascending; sold-out ones included (BR-14). */
export async function listEvents({ page, pageSize }: ListEventsQuery): Promise<EventPage> {
  const now = await dbNow();
  const where = { deletedAt: null, startsAt: { gt: now } };
  const [items, total] = await Promise.all([
    prisma.event.findMany({
      where,
      orderBy: { startsAt: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.event.count({ where }),
  ]);
  return { items, page, pageSize, total };
}
