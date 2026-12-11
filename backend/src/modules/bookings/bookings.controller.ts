import type { Request, Response } from 'express';
import * as bookingsService from './bookings.service.js';

export async function book(req: Request, res: Response): Promise<void> {
  const { id } = req.params as { id: string };
  const { tickets } = req.body as { tickets: number };
  const booking = await bookingsService.bookTickets(req.user!.id, id, tickets);
  const { userId: _userId, eventId: _eventId, event, ...rest } = booking;
  const { deletedAt, ...summary } = event;
  res.status(201).json({
    ...rest,
    totalPriceCents: Number(booking.totalPriceCents), // never let a BigInt reach res.json
    event: { ...summary, isDeleted: deletedAt !== null },
  });
}
