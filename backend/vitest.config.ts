import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

// Tests read backend/.env.test only; the dev .env is never loaded (DEC-060).
const testEnv = parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>;

export default defineConfig({
  test: {
    environment: 'node',
    env: testEnv,
    include: ['tests/**/*.test.ts'],
  },
});
