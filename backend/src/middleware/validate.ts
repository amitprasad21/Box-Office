import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { validationError } from '../errors/AppError.js';
import { zodIssueDetails } from '../errors/zodIssueDetails.js';

export interface ValidationSchemas {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
}

const VALIDATION_MESSAGE = 'Request validation failed.';

/** Parses one source; a failure becomes 400 VALIDATION_ERROR with field details (DEC-023). */
function parse(schema: ZodType, value: unknown): unknown {
  const result = schema.safeParse(value);
  if (!result.success) throw validationError(VALIDATION_MESSAGE, zodIssueDetails(result.error));
  return result.data;
}

/**
 * Validates params, then query, then body, and replaces each with its parsed value.
 * Routes mount it after authenticate and requireAdmin (check order 401 → 403 → 400).
 * Express 5 exposes req.query as a getter, so it is shadowed on the request (Risk R10).
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, _res, next) => {
    if (schemas.params) req.params = parse(schemas.params, req.params) as typeof req.params;
    if (schemas.query) {
      Object.defineProperty(req, 'query', {
        value: parse(schemas.query, req.query),
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }
    if (schemas.body) req.body = parse(schemas.body, req.body ?? {});
    next();
  };
}
