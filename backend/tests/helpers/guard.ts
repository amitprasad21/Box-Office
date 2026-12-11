/**
 * Refuses to run tests unless DATABASE_URL names a database ending in `_test`,
 * so a test run can never truncate the dev database (R12). Never echoes the URL,
 * which contains the database password.
 */
export function assertTestDatabaseUrl(url: string | undefined): void {
  let name: string;
  try {
    name = decodeURIComponent(new URL(url ?? '').pathname.slice(1));
  } catch {
    throw new Error('Refusing to run tests: DATABASE_URL in .env.test is missing or invalid');
  }
  if (!name.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against database "${name}": DATABASE_URL in .env.test must name a database ending in _test`,
    );
  }
}
