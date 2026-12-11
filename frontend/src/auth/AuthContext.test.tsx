import { describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { useAuth } from './AuthContext';
import { apiRequest } from '../lib/api';
import { renderWithProviders } from '../test/renderWithProviders';
import { errorBody, stubFetch } from '../test/fetchStub';
import { admin, adminAuth, priya, userAuth } from '../test/fixtures';

function AuthProbe() {
  const { token, user, isAuthenticated, isAdmin, login, logout } = useAuth();
  const location = useLocation();
  const reason = (location.state as { reason?: string } | null)?.reason ?? 'none';
  return (
    <div>
      <p>token: {token ?? 'none'}</p>
      <p>user: {user?.name ?? 'none'}</p>
      <p>authenticated: {String(isAuthenticated)}</p>
      <p>admin: {String(isAdmin)}</p>
      <p>path: {location.pathname}</p>
      <p>reason: {reason}</p>
      <button type="button" onClick={() => login(adminAuth.token, admin)}>
        log in as admin
      </button>
      <button type="button" onClick={() => logout('expired')}>
        expire
      </button>
      <button type="button" onClick={() => logout()}>
        log out
      </button>
    </div>
  );
}

describe('AuthProvider: hydration and login', () => {
  it('starts logged out when nothing is stored', () => {
    renderWithProviders(<AuthProbe />);

    expect(screen.getByText('token: none')).toBeInTheDocument();
    expect(screen.getByText('authenticated: false')).toBeInTheDocument();
  });

  it('hydrates synchronously from auth.token and auth.user on the first render', () => {
    renderWithProviders(<AuthProbe />, { auth: userAuth });

    expect(screen.getByText('token: user-token')).toBeInTheDocument();
    expect(screen.getByText('user: Priya Sharma')).toBeInTheDocument();
    expect(screen.getByText('authenticated: true')).toBeInTheDocument();
  });

  it.each([
    ['not JSON', '{oops'],
    ['missing id', JSON.stringify({ ...priya, id: undefined })],
    ['unknown role', JSON.stringify({ ...priya, role: 'ROOT' })],
    ['null', 'null'],
  ])('clears both keys and logs out when auth.user is malformed (%s)', (_label, rawUser) => {
    localStorage.setItem('auth.token', 'user-token');
    localStorage.setItem('auth.user', rawUser);

    renderWithProviders(<AuthProbe />);

    expect(screen.getByText('authenticated: false')).toBeInTheDocument();
    expect(localStorage.getItem('auth.token')).toBeNull();
    expect(localStorage.getItem('auth.user')).toBeNull();
  });

  it('treats a token without a user as logged out', () => {
    localStorage.setItem('auth.token', 'user-token');

    renderWithProviders(<AuthProbe />);

    expect(screen.getByText('authenticated: false')).toBeInTheDocument();
  });

  it('login(token, user) writes both keys and updates state', async () => {
    renderWithProviders(<AuthProbe />);

    await userEvent.click(screen.getByRole('button', { name: 'log in as admin' }));

    expect(localStorage.getItem('auth.token')).toBe('admin-token');
    expect(JSON.parse(localStorage.getItem('auth.user') ?? 'null')).toEqual(admin);
    expect(screen.getByText('user: Site Admin')).toBeInTheDocument();
  });

  it('derives isAdmin from the stored role', () => {
    const { unmount } = renderWithProviders(<AuthProbe />, { auth: userAuth });
    expect(screen.getByText('admin: false')).toBeInTheDocument();
    unmount();
    localStorage.clear();

    renderWithProviders(<AuthProbe />, { auth: adminAuth });
    expect(screen.getByText('admin: true')).toBeInTheDocument();
  });
});

describe('AuthProvider: logout, cross-tab and expired sessions', () => {
  it("logout('expired') clears storage and the query cache and goes to /login with the reason", async () => {
    const { queryClient } = renderWithProviders(<AuthProbe />, {
      auth: userAuth,
      route: '/bookings',
    });
    queryClient.setQueryData(['bookings', 'me'], { items: ['previous user data'] });
    const clear = vi.spyOn(queryClient, 'clear');

    await userEvent.click(screen.getByRole('button', { name: 'expire' }));

    expect(localStorage.getItem('auth.token')).toBeNull();
    expect(localStorage.getItem('auth.user')).toBeNull();
    expect(clear).toHaveBeenCalled();
    expect(queryClient.getQueryData(['bookings', 'me'])).toBeUndefined();
    expect(screen.getByText('authenticated: false')).toBeInTheDocument();
    expect(screen.getByText('path: /login')).toBeInTheDocument();
    expect(screen.getByText('reason: expired')).toBeInTheDocument();
  });

  it('logout() without a reason goes to /login with no reason', async () => {
    renderWithProviders(<AuthProbe />, { auth: userAuth });

    await userEvent.click(screen.getByRole('button', { name: 'log out' }));

    expect(screen.getByText('path: /login')).toBeInTheDocument();
    expect(screen.getByText('reason: none')).toBeInTheDocument();
  });

  it('logs out when another tab removes auth.token', () => {
    renderWithProviders(<AuthProbe />, { auth: userAuth });

    act(() => {
      localStorage.removeItem('auth.token');
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'auth.token',
          oldValue: 'user-token',
          newValue: null,
          storageArea: localStorage,
        }),
      );
    });

    expect(screen.getByText('authenticated: false')).toBeInTheDocument();
    expect(screen.getByText('path: /login')).toBeInTheDocument();
  });

  it('ignores storage events for other keys', () => {
    renderWithProviders(<AuthProbe />, { auth: userAuth });

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'something.else', newValue: null }));
    });

    expect(screen.getByText('authenticated: true')).toBeInTheDocument();
  });

  it('registers the unauthenticated handler on mount: a session 401 logs out as expired', async () => {
    renderWithProviders(<AuthProbe />, { auth: userAuth });
    stubFetch({ status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') });

    await act(async () => {
      await apiRequest('/events').catch(() => undefined);
    });

    await waitFor(() => expect(screen.getByText('reason: expired')).toBeInTheDocument());
    expect(screen.getByText('path: /login')).toBeInTheDocument();
    expect(localStorage.getItem('auth.token')).toBeNull();
  });
});
