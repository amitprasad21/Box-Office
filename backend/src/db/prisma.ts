import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

// One client for the whole process; the URL comes from the validated env (DEC-032).
export const prisma = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
