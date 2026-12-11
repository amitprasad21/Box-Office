import { z } from 'zod';

/** The schema maximum equals the capacity ceiling; the real cap is seatsAvailable (DEC-063). */
export const TICKETS_MAX = 100_000;

const TICKETS_MESSAGE = `Must be a whole number between 1 and ${TICKETS_MAX}.`;

/** Strict: any other key (userId, price...) is rejected (SEC-04). */
export const bookBodySchema = z.strictObject({
  tickets: z
    .int({ error: TICKETS_MESSAGE })
    .min(1, { error: TICKETS_MESSAGE })
    .max(TICKETS_MAX, { error: TICKETS_MESSAGE }),
});
export type BookInput = z.infer<typeof bookBodySchema>;

/** Cancel takes no body: none or {} is accepted, any field is rejected (DEC-063). */
export const cancelBodySchema = z.strictObject({});
