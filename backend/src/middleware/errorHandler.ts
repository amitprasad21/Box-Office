import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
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
  if (err instanceof ZodError) {
    return new AppError('VALIDATION_ERROR', 'Request validation failed.', zodIssueDetails(err));
  }
  if (bodyParserType(err) === 'entity.parse.failed') {
    return new AppError('VALIDATION_ERROR', 'Request body is not valid JSON.', [
      { field: 'body', message: 'Malformed JSON.' },
    ]);
  }
  if (bodyParserType(err) === 'entity.too.large') {
    return new AppError('VALIDATION_ERROR', 'Request body is too large.', [
      { field: 'body', message: 'Request body is too large.' },
    ]);
  }
  return new AppError('INTERNAL_ERROR', 'Something went wrong. Please try again later.');
}

/** express.json marks its errors with a `type` string. */
function bodyParserType(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null || !('type' in err)) return undefined;
  return typeof err.type === 'string' ? err.type : undefined;
}

/** One detail per issue, field as a dotted path; each unknown key is named (API-SPECIFICATION 2.1). */
function zodIssueDetails(err: ZodError): ErrorDetail[] {
  return err.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        field: [...issue.path, key].join('.'),
        message: 'Unrecognized key.',
      }));
    }
    return [{ field: issue.path.join('.'), message: issue.message }];
  });
}
