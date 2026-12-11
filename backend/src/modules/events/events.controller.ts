import type { Request, Response } from 'express';
import type {
  AddSeatsInput,
  CreateEventInput,
  ListEventsQuery,
  SearchEventsQuery,
  UpdateEventInput,
} from './events.schemas.js';
import { serializeEvent } from './events.serializer.js';
import * as eventsService from './events.service.js';

export async function create(req: Request, res: Response): Promise<void> {
  const event = await eventsService.createEvent(req.body as CreateEventInput);
  res.status(201).json(serializeEvent(event));
}

export async function list(req: Request, res: Response): Promise<void> {
  const page = await eventsService.listEvents(req.query as unknown as ListEventsQuery);
  res.status(200).json({ ...page, items: page.items.map(serializeEvent) });
}

export async function search(req: Request, res: Response): Promise<void> {
  const page = await eventsService.searchEvents(req.query as unknown as SearchEventsQuery);
  res.status(200).json({ ...page, items: page.items.map(serializeEvent) });
}

export async function update(req: Request<{ id: string }>, res: Response): Promise<void> {
  const event = await eventsService.updateEvent(req.params.id, req.body as UpdateEventInput);
  res.status(200).json(serializeEvent(event));
}

export async function addSeats(req: Request<{ id: string }>, res: Response): Promise<void> {
  const event = await eventsService.addSeats(req.params.id, req.body as AddSeatsInput);
  res.status(200).json(serializeEvent(event));
}

export async function remove(req: Request<{ id: string }>, res: Response): Promise<void> {
  await eventsService.deleteEvent(req.params.id);
  res.status(204).end();
}
