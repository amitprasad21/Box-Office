import type { Event } from '@prisma/client';
import { dbNow } from '../../db/dbNow.js';
import { prisma } from '../../db/prisma.js';
import { validationError } from '../../errors/AppError.js';
import type { CreateEventInput } from './events.schemas.js';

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
