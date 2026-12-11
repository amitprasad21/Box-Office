import { z } from 'zod';
import { trimmedString } from '../shared/schemas.js';

const EMAIL_MAX = 254;

/** Trimmed and lowercased before the format and length checks (DEC-058). */
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email({ error: 'Must be a valid email address.' })
      .max(EMAIL_MAX, { error: `Must be at most ${EMAIL_MAX} characters.` }),
  );

/** Strict: any other key, including role, is rejected (BR-16, SEC-04). */
export const registerBodySchema = z.strictObject({
  name: trimmedString(1, 100),
  email: emailSchema,
  password: z.string(),
});
export type RegisterInput = z.infer<typeof registerBodySchema>;
