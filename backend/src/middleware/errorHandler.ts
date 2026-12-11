import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { ZodError } from 'zod';
import {
  AppError,
  conflict,
  notFound,
  validationError,
  type ErrorDetail,
} from '../errors/AppError.js';
import { zodIssueDetails } from '../errors/zodIssueDetails.js';
import { logger as defaultLogger } from '../lib/logger.js';

/** Any route or method not matched by a router (DEC-058). */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(notFound('Route not found.'));
};

/**
 * The only place that writes error responses (DEC-023). Unexpected errors are logged with
 * their stack at `error`; the body stays generic (DEC-032). Request data is never logged.
 * Uses req.log from pino-http, or `logger` when the error happened before it (bad JSON).
 */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (err, req, res, next) => {
    // Too late for an envelope: let Express close the connection.
    if (res.headersSent) return next(err);
    const error = toAppError(err);
    if (error.status >= 500) (req.log ?? logger).error({ err: err as unknown }, 'unhandled error');
    const body: { code: string; message: string; details?: ErrorDetail[] } = {
      code: error.code,
      message: error.message,
    };
    if (error.details) body.details = error.details;
    res.status(error.status).json({ error: body });
  };
}

export const errorHandler: ErrorRequestHandler = createErrorHandler(defaultLogger);

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    return validationError('Request validation failed.', zodIssueDetails(err));
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    const target = uniqueTarget(err);
    if (target.has('code') || target.has('events_code_key')) {
      return conflict('EVENT_CODE_TAKEN', 'This event code is already in use.');
    }
    if (target.has('email') || target.has('users_email_key')) {
      return conflict('EMAIL_TAKEN', 'An account with this email already exists.');
    }
  }
  switch (bodyParserType(err)) {
    case 'entity.parse.failed':
      return validationError('Request body is not valid JSON.', [
        { field: 'body', message: 'Malformed JSON.' },
      ]);
    case 'entity.too.large':
      return validationError('Request body is too large.', [
        { field: 'body', message: 'Request body is too large.' },
      ]);
  }
  // Other body-parser failures (charset, encoding) are about the request body.
  if (bodyParserType(err) !== undefined && isClientStatus(err)) {
    return validationError('Request body could not be read.', [
      { field: 'body', message: 'Unsupported body encoding.' },
    ]);
  }
  // Any other 4xx raised by Express itself, e.g. a malformed percent-encoded path.
  if (isClientStatus(err)) return validationError('Request is malformed.');
  return new AppError('INTERNAL_ERROR', 'Something went wrong. Please try again later.');
}

/** express.json marks its errors with a `type` string. */
function bodyParserType(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null || !('type' in err)) return undefined;
  return typeof err.type === 'string' ? err.type : undefined;
}

/** Errors from Express and body-parser carry an http status; 4xx means a client mistake. */
function isClientStatus(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const status = 'status' in err ? err.status : 'statusCode' in err ? err.statusCode : undefined;
  return typeof status === 'number' && status >= 400 && status < 500;
}

/** P2002 names the violated columns (array) or the unique index (string), depending on the driver. */
function uniqueTarget(err: Prisma.PrismaClientKnownRequestError): Set<string> {
  const target = err.meta?.target;
  return new Set(Array.isArray(target) ? target.map(String) : [String(target)]);
}
