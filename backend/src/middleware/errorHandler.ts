import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, type ErrorDetail } from '../errors/AppError.js';

/** Any route or method not matched by a router (DEC-058). */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError('NOT_FOUND', 'Route not found.'));
};

/** The only place that writes error responses (DEC-023). */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const error = toAppError(err);
  const body: { code: string; message: string; details?: ErrorDetail[] } = {
    code: error.code,
    message: error.message,
  };
  if (error.details) body.details = error.details;
  res.status(error.status).json({ error: body });
};

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  return new AppError('INTERNAL_ERROR', 'Something went wrong. Please try again later.');
}
