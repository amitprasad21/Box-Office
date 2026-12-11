import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../shared/schemas.js';
import * as bookingsController from './bookings.controller.js';
import { bookBodySchema, cancelBodySchema } from './bookings.schemas.js';

// Mounted at /api: serves the book route under /events and the /bookings routes.
// Check order: authenticate (401) → validate (400) → service (404, 409).
export const bookingsRouter = Router();

bookingsRouter.post(
  '/events/:id/book',
  authenticate,
  validate({ params: idParamsSchema, body: bookBodySchema }),
  bookingsController.book,
);

bookingsRouter.get('/bookings/me', authenticate, bookingsController.listMine);

bookingsRouter.post(
  '/bookings/:id/cancel',
  authenticate,
  validate({ params: idParamsSchema, body: cancelBodySchema }),
  bookingsController.cancel,
);
