import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation, type InitialEntry } from 'react-router';
import { LoginPage } from './LoginPage';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { priya } from '../../test/fixtures';

function Elsewhere() {
  const location = useLocation();
  return <output aria-label="location">{location.pathname + location.search}</output>;
}

function renderLogin(route: InitialEntry = '/login') {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="*" element={<Elsewhere />} />
    </Routes>,
    { route },
  );
}

const location = () => screen.getByRole('status', { name: 'location' }).textContent;

async function fillLogin(email = 'priya.sharma@example.com', password = 'Monsoon#2027') {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  return user;
}

describe('AuthForm: login mode (T-P6.1)', () => {
  it('shows the login heading and the product statement', () => {
    renderLogin();

    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByText('Book seats for concerts, talks, matches and shows.')).toBeVisible();
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
  });

  it('logs in, stores the session and goes to /events (TC-UI-AUTH-02)', async () => {
    const fetchMock = stubFetch({ status: 200, body: { token: 'new-token', user: priya } });
    renderLogin();

    const user = await fillLogin();
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => expect(location()).toBe('/events'));
    const call = fetchCall(fetchMock);
    expect(call.url).toBe('/api/auth/login');
    expect(call.method).toBe('POST');
    expect(call.body).toEqual({ email: 'priya.sharma@example.com', password: 'Monsoon#2027' });
    expect(localStorage.getItem('auth.token')).toBe('new-token');
    expect(JSON.parse(localStorage.getItem('auth.user') ?? 'null')).toEqual(priya);
  });

  it('returns to the location RequireAuth saved', async () => {
    stubFetch({ status: 200, body: { token: 'new-token', user: priya } });
    renderLogin({ pathname: '/login', state: { from: { pathname: '/bookings' } } });

    const user = await fillLogin();
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => expect(location()).toBe('/bookings'));
  });

  it('login form shows generic error on 401 and does not log out globally (TC-UI-AUTH-03)', async () => {
    stubFetch(
      { status: 401, body: errorBody('UNAUTHENTICATED', 'Invalid email or password.') },
      { status: 429, body: errorBody('RATE_LIMITED') },
    );
    renderLogin();

    const user = await fillLogin();
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem('auth.token')).toBeNull();
    expect(screen.queryByText(/Your session has ended/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Too many attempts. Wait a minute, then try again.',
      ),
    );
  });

  it('shows the session-ended notice after an expired session', () => {
    renderLogin({ pathname: '/login', state: { reason: 'expired' } });

    expect(
      screen.getByText('Your session has ended. Log in again to continue.'),
    ).toBeInTheDocument();
  });

  it('validates empty and malformed fields without a request (TC-UI-AUTH-01)', async () => {
    const fetchMock = stubFetch();
    renderLogin();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter your email.');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Enter your password.');
    expect(screen.getByLabelText('Email')).toHaveFocus();

    await user.type(screen.getByLabelText('Email'), 'bad');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Enter a valid email address.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the pending state while the request is in flight (TC-UI-AUTH-07)', async () => {
    const fetchMock = stubFetch();
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    renderLogin();

    const user = await fillLogin();
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    const button = await screen.findByRole('button', { name: 'Logging in…' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly');

    await user.click(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
