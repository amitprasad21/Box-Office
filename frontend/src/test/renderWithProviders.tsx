import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';

export interface RenderOptions {
  /** Initial location for the MemoryRouter. */
  route?: string;
}

/**
 * Renders `ui` inside the app's providers with a fresh QueryClient per call
 * (retries off, so failures surface at once and no cache leaks between tests).
 */
export function renderWithProviders(ui: ReactElement, { route = '/events' }: RenderOptions = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}
