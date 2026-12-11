import type { Event, Prisma } from '@prisma/client';
import { dbNow, type DbClient } from '../../db/dbNow.js';
import { prisma } from '../../db/prisma.js';
import { conflict, notFound, validationError } from '../../errors/AppError.js';
import type {
  AddSeatsInput,
  CreateEventInput,
  ListEventsQuery,
  Pagination,
  SearchEventsQuery,
  UpdateEventInput,
} from './events.schemas.js';
import { MAX_CAPACITY } from './events.schemas.js';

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

/** Visible to customers: not deleted and not yet started (BR-14, DEC-021). */
export function upcomingWhere(now: Date): Prisma.EventWhereInput {
  return { deletedAt: null, startsAt: { gt: now } };
}

/** One page sorted by startsAt ascending, with the total over the same filter (DEC-024). */
async function findPage(
  where: Prisma.EventWhereInput,
  { page, pageSize }: Pagination,
): Promise<EventPage> {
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

/**
 * Upcoming, non-deleted events by startsAt ascending; sold-out ones included (BR-14).
 * includePast (admins only, enforced by the route) drops the startsAt filter, never the
 * deletedAt one (DEC-021).
 */
export async function listEvents({ includePast, ...paging }: ListEventsQuery): Promise<EventPage> {
  const where = includePast ? { deletedAt: null } : upcomingWhere(await dbNow());
  return findPage(where, paging);
}

/**
 * Prisma's contains becomes LIKE without escaping, so `%`, `_` and the escape character
 * `\\` are backslash-escaped to match literally (DEC-058, Risk R2, proven by a test).
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Search filters without paging. */
export type SearchFilters = Omit<SearchEventsQuery, 'page' | 'pageSize'>;

/**
 * Pure: the upcoming, non-deleted filter plus only the filters that are present, all
 * ANDed (BR-15). Text filters are case-insensitive contains; ranges are inclusive.
 */
export function buildSearchWhere(filters: SearchFilters, now: Date): Prisma.EventWhereInput {
  const where: Prisma.EventWhereInput = upcomingWhere(now);
  if (filters.name) where.name = { contains: escapeLike(filters.name), mode: 'insensitive' };
  if (filters.venue) where.venue = { contains: escapeLike(filters.venue), mode: 'insensitive' };
  if (filters.category) where.category = filters.category;
  // A separate AND term so the date range never replaces startsAt > now.
  if (filters.from || filters.to) {
    where.AND = [{ startsAt: { gte: filters.from, lte: filters.to } }];
  }
  if (filters.minPriceCents !== undefined || filters.maxPriceCents !== undefined) {
    where.ticketPriceCents = { gte: filters.minPriceCents, lte: filters.maxPriceCents };
  }
  return where;
}

/** Upcoming events narrowed by the filters that are present; never past or deleted ones. */
export async function searchEvents({
  page,
  pageSize,
  ...filters
}: SearchEventsQuery): Promise<EventPage> {
  return findPage(buildSearchWhere(filters, await dbNow()), { page, pageSize });
}

const eventNotFound = () => notFound('Event not found.');
const eventStarted = () => conflict('EVENT_STARTED', 'This event has already started.');

/** The non-deleted event, or 404 NOT_FOUND (unknown and soft-deleted look the same, BR-13). */
async function loadVisibleEventOr404(tx: DbClient, id: string): Promise<Event> {
  const event = await tx.event.findFirst({ where: { id, deletedAt: null } });
  if (!event) throw eventNotFound();
  return event;
}

/** Replaces an event's detail fields; never writes capacity or seatsAvailable (BR-09). */
export function updateEvent(id: string, input: UpdateEventInput): Promise<Event> {
  return prisma.$transaction(async (tx) => {
    const now = await dbNow(tx);
    const event = await loadVisibleEventOr404(tx, id);
    if (event.startsAt <= now) throw eventStarted();
    if (input.startsAt <= now) throw pastStartsAt(); // 400 after 404/409 (DEC-059)
    const { count } = await tx.event.updateMany({
      where: { id, deletedAt: null, startsAt: { gt: now } },
      data: input,
    });
    if (count === 0) throw eventNotFound(); // deleted between load and write
    return tx.event.findUniqueOrThrow({ where: { id } });
  });
}

/**
 * Adds seats to capacity and seatsAvailable in one conditional statement, so the two
 * columns never drift apart and concurrent bookings are safe (BR-12, DEC-012).
 */
export function addSeats(id: string, { seats }: AddSeatsInput): Promise<Event> {
  return prisma.$transaction(async (tx) => {
    const now = await dbNow(tx);
    const { count } = await tx.event.updateMany({
      where: {
        id,
        deletedAt: null,
        startsAt: { gt: now },
        // The ceiling sits in the same guarded statement, so parallel calls cannot
        // together push capacity above 100,000 (DEC-055, DEC-063).
        capacity: { lte: MAX_CAPACITY - seats },
      },
      data: { capacity: { increment: seats }, seatsAvailable: { increment: seats } },
    });
    if (count === 0) {
      // Nothing matched: diagnose in check order 404 → 409 EVENT_STARTED → 400 ceiling.
      const event = await loadVisibleEventOr404(tx, id);
      if (event.startsAt <= now) throw eventStarted();
      throw validationError('Request validation failed.', [
        { field: 'seats', message: `Total capacity cannot exceed ${MAX_CAPACITY}.` },
      ]);
    }
    return tx.event.findUniqueOrThrow({ where: { id } });
  });
}
