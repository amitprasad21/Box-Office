import { randomBytes } from 'node:crypto';

/**
 * E2E environment (DEC-060). E2E runs the real API against its own database, never the dev
 * or API-test database. Variables the caller may set:
 *
 *   E2E_DATABASE_URL  defaults to the docker-compose Postgres (local defaults) and the
 *                     database `event_booking_e2e`; the name must end in `_e2e`.
 *                     Create it once: docker exec event-booking-db createdb -U postgres event_booking_e2e
 *
 *   E2E_API_PORT / E2E_WEB_PORT  default 4000 / 5173; override when those ports are taken.
 *
 * The JWT secret and the seeded admin password are generated per run, so no secret lives in
 * a file. They are stored in process.env so Playwright workers (child processes) see the same
 * values as the config and global setup.
 */
const DEFAULT_DATABASE_URL =
  'postgresql://postgres:postgres@localhost:5432/event_booking_e2e?schema=public';

process.env.E2E_DATABASE_URL ||= DEFAULT_DATABASE_URL;
process.env.E2E_JWT_SECRET ||= randomBytes(32).toString('hex');
process.env.E2E_ADMIN_PASSWORD ||= `e2e-${randomBytes(12).toString('hex')}`;

const databaseUrl = process.env.E2E_DATABASE_URL;
const databaseName = new URL(databaseUrl).pathname.slice(1);
if (!databaseName.endsWith('_e2e')) {
  throw new Error(
    `Refusing to run E2E against database "${databaseName}": E2E_DATABASE_URL must name a database ending in _e2e`,
  );
}

export const API_PORT = Number(process.env.E2E_API_PORT || 4000);
export const WEB_PORT = Number(process.env.E2E_WEB_PORT || 5173);
export const API_URL = `http://localhost:${API_PORT}`;
export const WEB_URL = `http://localhost:${WEB_PORT}`;

export const ADMIN_EMAIL = 'admin@boxoffice.test';
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;

/** Environment for the backend processes (API server, migrations, seed). */
export const backendEnv: Record<string, string> = {
  NODE_ENV: 'test', // rate limiting off, bcrypt cost 4, silent logs (DEC-060)
  PORT: String(API_PORT),
  DATABASE_URL: databaseUrl,
  JWT_SECRET: process.env.E2E_JWT_SECRET,
  FRONTEND_ORIGIN: WEB_URL,
  TRUST_PROXY: '',
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
};
