import type { Request, Response } from 'express';
import type { CreateEventInput } from './events.schemas.js';
import * as eventsService from './events.service.js';

export async function create(req: Request, res: Response): Promise<void> {
  const event = await eventsService.createEvent(req.body as CreateEventInput);
  const { deletedAt: _deletedAt, ...body } = event;
  res.status(201).json(body);
}
