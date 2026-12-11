import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, type InitialEntry } from 'react-router';
import { AuthProvider } from '../auth/AuthContext';
import { ToastProvider } from '../components/ui/Toast';
import type { User } from '../lib/api';

export interface RenderOptions {
  /** Initial location for the MemoryRouter: a path, or a location with router state. */
  route?: InitialEntry;
  /** Stored session to hydrate from (written to localStorage before render). */
  auth?: { token: string; user: User };
}

/**
 * Renders `ui` inside the app's providers with a fresh QueryClient per call
 * (retries off, so failures surface at once and no cache leaks between tests).
 */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/events', auth }: RenderOptions = {},
) {
  if (auth) {
    localStorage.setItem('auth.token', auth.token);
    localStorage.setItem('auth.user', JSON.stringify(auth.user));
  }
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <AuthProvider>
            <ToastProvider>{ui}</ToastProvider>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}
