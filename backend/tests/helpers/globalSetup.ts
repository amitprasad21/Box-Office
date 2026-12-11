import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

/** Runs once per test run: brings the test database to the latest migration (DEC-060). */
export default function setup(): void {
  const testEnv = parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>;
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, ...testEnv },
  });
}
