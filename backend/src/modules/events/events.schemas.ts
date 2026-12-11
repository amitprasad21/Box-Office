import { z } from 'zod';
import { trimmedString } from '../shared/schemas.js';

const CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'COMEDY', 'OTHER'] as const;

export const MAX_CAPACITY = 100_000; // DEC-055
export const MAX_PRICE_CENTS = 10_000_000; // ₹1,00,000 in paise (DEC-015)

const categorySchema = z.enum(CATEGORIES, {
  error: `Must be one of ${CATEGORIES.join(', ')}.`,
});

/** ISO 8601 date-time with Z or an explicit offset, converted to a Date (DEC-017). */
const isoDateTime = z.iso
  .datetime({ offset: true, error: 'Must be an ISO 8601 date-time with an offset.' })
  .transform((value) => new Date(value));

/** Absolute http(s) URL only: no ftp, javascript: or data: (SEC-17). */
function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Trimmed, then uppercased, then 3–20 of A–Z, 0–9 and '-' (BR-20). */
const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{3,20}$/, {
    error: 'Must be 3 to 20 characters: letters, digits and hyphens.',
  });

const optionalText = (schema: z.ZodType<string>) =>
  schema.nullish().transform((value) => value ?? null);

/** Detail fields shared by create and update (PUT never accepts seat fields, DEC-013). */
const eventDetailsShape = {
  code: codeSchema,
  name: trimmedString(1, 120),
  venue: trimmedString(1, 120),
  category: categorySchema,
  startsAt: isoDateTime,
  ticketPriceCents: z
    .int({ error: 'Must be a whole number of paise.' })
    .min(0, { error: `Must be between 0 and ${MAX_PRICE_CENTS}.` })
    .max(MAX_PRICE_CENTS, { error: `Must be between 0 and ${MAX_PRICE_CENTS}.` }),
  description: optionalText(
    z.string().trim().max(2000, { error: 'Must be at most 2000 characters.' }),
  ),
  imageUrl: optionalText(
    z
      .string()
      .trim()
      .max(2048, { error: 'Must be at most 2048 characters.' })
      .refine(isHttpUrl, { error: 'Must be an http or https URL.' }),
  ),
};

export const createEventBodySchema = z.strictObject({
  ...eventDetailsShape,
  capacity: z
    .int({ error: 'Must be a whole number.' })
    .min(1, { error: `Must be between 1 and ${MAX_CAPACITY}.` })
    .max(MAX_CAPACITY, { error: `Must be between 1 and ${MAX_CAPACITY}.` }),
});

export type CreateEventInput = z.infer<typeof createEventBodySchema>;

/** Seats to add: an integer 1–100,000 (BR-12); the 100,000 total ceiling is the service's. */
export const addSeatsBodySchema = z.strictObject({
  seats: z
    .int({ error: 'Must be a whole number.' })
    .min(1, { error: `Must be between 1 and ${MAX_CAPACITY}.` })
    .max(MAX_CAPACITY, { error: `Must be between 1 and ${MAX_CAPACITY}.` }),
});

export type AddSeatsInput = z.infer<typeof addSeatsBodySchema>;

/** PUT is a full replacement of the details; capacity and seatsAvailable are 400 (DEC-013). */
export const updateEventBodySchema = z.strictObject(eventDetailsShape);

export type UpdateEventInput = z.infer<typeof updateEventBodySchema>;

const positiveInt = (max?: number) => {
  const base = z.coerce
    .number({ error: 'Must be a whole number.' })
    .int({ error: 'Must be a whole number.' });
  const ranged = base.min(1, {
    error: max ? `Must be between 1 and ${max}.` : 'Must be at least 1.',
  });
  return max ? ranged.max(max, { error: `Must be between 1 and ${max}.` }) : ranged;
};

/** page ≥ 1 (default 1), pageSize 1–50 (default 12; larger is rejected, not clamped) (BR-26). */
export const paginationShape = {
  page: positiveInt().default(1),
  pageSize: positiveInt(50).default(12),
};

export const listEventsQuerySchema = z.strictObject({
  ...paginationShape,
  includePast: z
    .enum(['true', 'false'], { error: 'Must be true or false.' })
    .default('false')
    .transform((value) => value === 'true'),
});

export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;

/** The parsed page and pageSize, shared by list and search. */
export type Pagination = Pick<ListEventsQuery, 'page' | 'pageSize'>;

/** A price in a query string: an integer 0–10,000,000 paise. */
const priceQuery = z.coerce
  .number({ error: 'Must be a whole number of paise.' })
  .int({ error: 'Must be a whole number of paise.' })
  .min(0, { error: `Must be between 0 and ${MAX_PRICE_CENTS}.` })
  .max(MAX_PRICE_CENTS, { error: `Must be between 0 and ${MAX_PRICE_CENTS}.` });

/** Drops params whose value is empty or whitespace only: they count as absent (DEC-063). */
function dropBlankParams(query: unknown): unknown {
  if (typeof query !== 'object' || query === null) return query;
  return Object.fromEntries(
    Object.entries(query).filter(([, value]) => !(typeof value === 'string' && !value.trim())),
  );
}

/** Search filters, all optional and AND-combined (BR-15); unknown params are 400 (DEC-058). */
export const searchEventsQuerySchema = z.preprocess(
  dropBlankParams,
  z
    .strictObject({
      ...paginationShape,
      name: z.string().trim().max(120, { error: 'Must be at most 120 characters.' }).optional(),
      venue: z.string().trim().max(120, { error: 'Must be at most 120 characters.' }).optional(),
      category: categorySchema.optional(),
      from: isoDateTime.optional(),
      to: isoDateTime.optional(),
      minPriceCents: priceQuery.optional(),
      maxPriceCents: priceQuery.optional(),
    })
    .superRefine((query, ctx) => {
      if (query.from && query.to && query.from > query.to) {
        ctx.addIssue({ code: 'custom', path: ['from'], message: 'Must not be after to.' });
      }
      const { minPriceCents: min, maxPriceCents: max } = query;
      if (min !== undefined && max !== undefined && min > max) {
        ctx.addIssue({
          code: 'custom',
          path: ['minPriceCents'],
          message: 'Must not be greater than maxPriceCents.',
        });
      }
    }),
);

export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;
