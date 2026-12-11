import type { Request, Response } from 'express';
import type { BookInput } from './bookings.schemas.js';
import { toBookingDto } from './bookings.serializer.js';
import * as bookingsService from './bookings.service.js';

export async function book(req: Request, res: Response): Promise<void> {
  const { id } = req.params as { id: string };
  const { tickets } = req.body as BookInput;
  const booking = await bookingsService.bookTickets(req.user!.id, id, tickets);
  res.status(201).json(toBookingDto(booking));
}

export async function listMine(req: Request, res: Response): Promise<void> {
  const bookings = await bookingsService.listMyBookings(req.user!.id);
  res.status(200).json({ items: bookings.map(toBookingDto) });
}

export async function cancel(req: Request, res: Response): Promise<void> {
  const { id } = req.params as { id: string };
  const booking = await bookingsService.cancelBooking(req.user!.id, id);
  res.status(200).json(toBookingDto(booking));
}
