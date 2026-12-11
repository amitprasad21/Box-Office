import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

/** App-wide TanStack Query defaults (FRONTEND-ARCHITECTURE §6.1). No optimistic updates (§6.4). */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000, // seat counts change; 30 s balances freshness and requests
        refetchOnWindowFocus: true, // returning to the tab shows current seats
        // Retry once on 5xx or network failure only; a 4xx will not change on retry.
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status < 500) && failureCount < 1,
      },
      mutations: { retry: false }, // never auto-repeat a booking or cancellation
    },
  });
}
