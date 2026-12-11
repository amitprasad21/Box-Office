import { prisma } from '../../src/db/prisma.js';

/** Empties every table. Fixed statement, no user input (DEC-032). */
export async function truncateAll(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE "bookings", "events", "users" RESTART IDENTITY CASCADE`;
}

/** The database clock, the same source the services use (DEC-056). */
export async function dbNow(): Promise<Date> {
  const [row] = await prisma.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
  if (!row) throw new Error('SELECT now() returned no row');
  return row.now;
}
