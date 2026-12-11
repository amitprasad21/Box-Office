import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from './api';
import { createQueryClient } from './queryClient';

describe('createQueryClient (FRONTEND-ARCHITECTURE §6.1)', () => {
  const defaults = createQueryClient().getDefaultOptions();
  const retry = defaults.queries?.retry as (count: number, error: unknown) => boolean;

  it('keeps data fresh for 30 s and refetches on window focus', () => {
    expect(defaults.queries?.staleTime).toBe(30_000);
    expect(defaults.queries?.refetchOnWindowFocus).toBe(true);
  });

  it('retries a query once on a 5xx or network failure', () => {
    expect(retry(0, new ApiError(500, 'INTERNAL_ERROR', 'x'))).toBe(true);
    expect(retry(0, new NetworkError())).toBe(true);
    expect(retry(1, new ApiError(502, 'INTERNAL_ERROR', 'x'))).toBe(false);
    expect(retry(1, new NetworkError())).toBe(false);
  });

  it('never retries a 4xx', () => {
    expect(retry(0, new ApiError(401, 'UNAUTHENTICATED', 'x'))).toBe(false);
    expect(retry(0, new ApiError(404, 'NOT_FOUND', 'x'))).toBe(false);
  });

  it('never retries mutations, so a booking or cancellation is not repeated', () => {
    expect(defaults.mutations?.retry).toBe(false);
  });
});
