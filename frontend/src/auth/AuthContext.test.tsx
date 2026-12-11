import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { useAuth } from './AuthContext';
import { renderWithProviders } from '../test/renderWithProviders';
import { admin, adminAuth, priya, userAuth } from '../test/fixtures';

function AuthProbe() {
  const { token, user, isAuthenticated, isAdmin, login } = useAuth();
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
