import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

// Tests read backend/.env.test only; the dev .env is never loaded (DEC-060).
const testEnv = parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>;

export default defineConfig({
  test: {
    environment: 'node',
    env: testEnv, // applied to every worker before modules load
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/helpers/globalSetup.ts'], // guard + migrate deploy, once per run
    setupFiles: ['tests/helpers/setupDb.ts'], // truncate before each test
    fileParallelism: false, // test files share one database and truncate it (DEC-043)
    testTimeout: 15_000, // concurrency tests run 20 transactions
    hookTimeout: 30_000, // migrate deploy in global setup
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts', 'src/**/*.d.ts'],
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
