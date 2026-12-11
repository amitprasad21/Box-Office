import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireAdmin } from '../../middleware/requireAdmin.js';
import { validate } from '../../middleware/validate.js';
import * as eventsController from './events.controller.js';
import { createEventBodySchema, listEventsQuerySchema } from './events.schemas.js';

// Chain per route: authenticate → requireAdmin (admin routes) → validate → controller,
// giving the check order 401 → 403 → 400 (DEC-059). Authentication is mounted per route,
// not router-wide, so an unknown path or method under /api/events stays 404 (DEC-058).
export const eventsRouter = Router();

eventsRouter.post(
  '/',
  authenticate,
  requireAdmin,
  validate({ body: createEventBodySchema }),
  eventsController.create,
);

eventsRouter.get(
  '/',
  authenticate,
  validate({ query: listEventsQuerySchema }),
  eventsController.list,
);
