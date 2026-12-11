import { z } from 'zod';

// The only module that reads process.env (DEC-032). Everything else imports `env`.

const optionalString = z
  .string()
  .optional()
  .transform((value) => (value === undefined || value.trim() === '' ? undefined : value));

const schema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'], {
      error: 'must be development, test or production',
    })
    .default('development'),
  PORT: z.coerce
    .number({ error: 'must be a port number' })
    .int({ error: 'must be a port number' })
    .min(1, { error: 'must be a port number' })
    .max(65535, { error: 'must be a port number' })
    .default(4000),
  DATABASE_URL: z.url({ error: 'is required and must be a database URL' }),
  JWT_SECRET: z
    .string({ error: 'is required' })
    .min(32, { error: 'must be at least 32 characters' }),
  // Trailing slashes stripped so the value equals the browser's Origin header (CORS).
  FRONTEND_ORIGIN: z
    .url({ error: 'is required and must be a URL' })
    .transform((value) => value.replace(/\/+$/, '')),
  // Express `trust proxy` hop count; empty or absent means off (DEC-060).
  TRUST_PROXY: z
    .string()
    .optional()
    .refine((value) => value === undefined || value === '' || /^\d+$/.test(value), {
      error: 'must be empty or a whole number of proxy hops',
    })
    .transform((value) => (value === undefined || value === '' ? false : Number(value))),
  // Read only by prisma/seed.ts, which validates them itself (DEC-031).
  ADMIN_EMAIL: optionalString,
  ADMIN_PASSWORD: optionalString,
});

export type Env = Readonly<
  z.infer<typeof schema> & {
    bcryptCost: number;
    rateLimitEnabled: boolean;
    logLevel: 'silent' | 'info';
  }
>;

/** Parses an environment source. Throws an Error naming each invalid variable, never its value. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`);
    throw new Error(`Invalid environment: ${problems.join('; ')}`);
  }
  const isTest = result.data.NODE_ENV === 'test';
  return Object.freeze({
    ...result.data,
    // Test-mode settings derived here so callers read intent, not NODE_ENV (DEC-060, DEC-030).
    bcryptCost: isTest ? 4 : 12,
    rateLimitEnabled: !isTest,
    logLevel: isTest ? 'silent' : 'info',
  });
}

export const env: Env = parseEnv(process.env);
