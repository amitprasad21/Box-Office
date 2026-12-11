import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

/** The Prisma client or an interactive-transaction client. */
export type DbClient = Prisma.TransactionClient;

/**
 * The database clock, read once per transaction or read-only request (DEC-056).
 * Parameterless raw query; the API server clock is never used for business time.
 * Pass the transaction client so "now" is read inside the same transaction.
 */
export async function dbNow(client: DbClient = prisma): Promise<Date> {
  const [row] = await client.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
  if (!row) throw new Error('SELECT now() returned no row');
  return row.now;
}
