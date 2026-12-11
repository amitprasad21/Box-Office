import { z } from 'zod';

const CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'COMEDY', 'OTHER'] as const;

export const createEventBodySchema = z.strictObject({
  code: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase()),
  name: z.string().trim(),
  venue: z.string().trim(),
  category: z.enum(CATEGORIES),
  startsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  ticketPriceCents: z.int(),
  capacity: z.int(),
  description: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value ?? null),
  imageUrl: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value ?? null),
});

export type CreateEventInput = z.infer<typeof createEventBodySchema>;
