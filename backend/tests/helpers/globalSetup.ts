import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { assertTestDatabaseUrl } from './guard.js';

/** Runs once per test run: guards the target, then applies migrations (DEC-060). */
export default function setup(): void {
  const testEnv = parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>;
  assertTestDatabaseUrl(testEnv.DATABASE_URL);
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, ...testEnv },
  });
}
