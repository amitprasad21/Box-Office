import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireAdmin } from '../../middleware/requireAdmin.js';
import { validate } from '../../middleware/validate.js';
import * as eventsController from './events.controller.js';
import { createEventBodySchema } from './events.schemas.js';

// Chain: authenticate → requireAdmin (admin routes) → validate → controller (401 → 403 → 400).
export const eventsRouter = Router();

eventsRouter.use(authenticate);

eventsRouter.post(
  '/',
  requireAdmin,
  validate({ body: createEventBodySchema }),
  eventsController.create,
);
