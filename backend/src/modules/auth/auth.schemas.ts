import { z } from 'zod';

export const registerBodySchema = z.object({
  name: z.string().trim(),
  email: z.string().trim().toLowerCase(),
  password: z.string(),
});
export type RegisterInput = z.infer<typeof registerBodySchema>;
