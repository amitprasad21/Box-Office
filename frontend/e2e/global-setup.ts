import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { backendEnv } from './env';

const backendDir = fileURLToPath(new URL('../../backend/', import.meta.url));

function run(command: string, input?: string) {
  execSync(command, {
    cwd: backendDir,
    env: { ...process.env, ...backendEnv },
    input,
    stdio: [input === undefined ? 'ignore' : 'pipe', 'inherit', 'inherit'],
  });
}

/** Resets the E2E database and seeds the admin, demo events and the sold-out fixture. */
export default function globalSetup() {
  run('npx prisma migrate deploy');
  run(
    'npx prisma db execute --stdin --schema prisma/schema.prisma',
    'TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE;',
  );
  run('npx tsx prisma/seed.ts');
}
