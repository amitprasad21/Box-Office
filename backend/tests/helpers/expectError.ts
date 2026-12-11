import { expect } from 'vitest';
import type { Response } from 'supertest';

/**
 * Asserts the standard error envelope (DEC-023): `{ error: { code, message, details? } }`,
 * a JSON content type and no leaked internals such as a stack.
 */
export function expectError(res: Response, status: number, code: string): void {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(res.headers['content-type']).toMatch(/application\/json/);
  expect(Object.keys(res.body as object)).toEqual(['error']);
  const error = (res.body as { error: Record<string, unknown> }).error;
  expect(error.code).toBe(code);
  expect(typeof error.message).toBe('string');
  expect(error).not.toHaveProperty('stack');
  const allowed = code === 'VALIDATION_ERROR' ? ['code', 'message', 'details'] : ['code', 'message'];
  for (const key of Object.keys(error)) expect(allowed).toContain(key);
}

/** The `details[].field` values of a VALIDATION_ERROR response. */
export function detailFields(res: Response): string[] {
  const details = (res.body as { error?: { details?: { field: string }[] } }).error?.details ?? [];
  return details.map((detail) => detail.field);
}
