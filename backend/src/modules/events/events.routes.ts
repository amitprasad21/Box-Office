import { Router, type RequestHandler } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireAdmin } from '../../middleware/requireAdmin.js';
import { validate } from '../../middleware/validate.js';
import * as eventsController from './events.controller.js';
import {
  createEventBodySchema,
  listEventsQuerySchema,
  searchEventsQuerySchema,
} from './events.schemas.js';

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

/**
 * includePast=true is admin only, checked on the raw query before validate so a USER gets
 * 403 even when other params are invalid (403 before 400, DEC-058). "false" is open to all.
 */
const requireAdminForIncludePast: RequestHandler = (req, res, next) => {
  if (req.query.includePast === 'true') return requireAdmin(req, res, next);
  next();
};

// GET / : authenticate → requireAdminForIncludePast → validate(query) → list.
eventsRouter.get(
  '/',
  authenticate,
  requireAdminForIncludePast,
  validate({ query: listEventsQuerySchema }),
  eventsController.list,
);

// Registered before any /:id route so "search" is never parsed as an id (DEC-027).
eventsRouter.get(
  '/search',
  authenticate,
  validate({ query: searchEventsQuerySchema }),
  eventsController.search,
);
