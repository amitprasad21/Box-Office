import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import * as bookingsController from './bookings.controller.js';

// Mounted at /api: serves the book route under /events and the /bookings routes.
export const bookingsRouter = Router();

bookingsRouter.post('/events/:id/book', authenticate, bookingsController.book);
