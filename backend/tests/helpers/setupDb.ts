import { afterAll, beforeEach } from 'vitest';
import { prisma } from '../../src/db/prisma.js';
import { truncateAll } from './db.js';
import { resetFactoryCounters } from './factories.js';

// Truncate before (not after) each test so a failure leaves its data for inspection.
beforeEach(async () => {
  await truncateAll();
  resetFactoryCounters();
});

afterAll(async () => {
  await prisma.$disconnect();
});
