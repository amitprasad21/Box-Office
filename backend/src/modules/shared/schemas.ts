import { z } from 'zod';

/** `:id` path params are UUIDs; malformed ones are 400, unknown ones 404 later (BR-28). */
export const idParamsSchema = z.strictObject({ id: z.uuid({ error: 'Must be a valid id.' }) });

/** Trims first, so length limits apply to the trimmed value (DEC-058). */
export function trimmedString(min: number, max: number) {
  return z
    .string()
    .trim()
    .min(min, { error: `Must be between ${min} and ${max} characters.` })
    .max(max, { error: `Must be between ${min} and ${max} characters.` });
}
