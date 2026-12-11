import { prisma } from './prisma.js';

/**
 * The database clock, read once per transaction or read-only request (DEC-056).
 * Parameterless raw query; the API server clock is never used for business time.
 */
export async function dbNow(): Promise<Date> {
  const [row] = await prisma.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
  if (!row) throw new Error('SELECT now() returned no row');
  return row.now;
}
