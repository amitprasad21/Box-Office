import type { Request, Response } from 'express';
import type { RegisterInput } from './auth.schemas.js';
import * as authService from './auth.service.js';

export async function register(req: Request, res: Response): Promise<void> {
  res.status(201).json(await authService.register(req.body as RegisterInput));
}
