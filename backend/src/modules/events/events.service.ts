import type { Event } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import type { CreateEventInput } from './events.schemas.js';

/** Creates an event with every seat available (BR-11, DEC-012). */
export function createEvent(input: CreateEventInput): Promise<Event> {
  return prisma.event.create({ data: { ...input, seatsAvailable: input.capacity } });
}
