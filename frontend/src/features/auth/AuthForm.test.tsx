import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation, useNavigate, type InitialEntry } from 'react-router';
import { LoginPage } from './LoginPage';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { priya } from '../../test/fixtures';

function LocationProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="location">{location.pathname + location.search}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Browser back
      </button>
    </>
  );
}

function renderLogin(route: InitialEntry = '/login') {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={null} />
      </Routes>
      <LocationProbe />
    </>,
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

describe('AuthForm: register mode (T-P6.2)', () => {
  it('?mode=register shows "Create an account" and the switch links toggle the URL', async () => {
    renderLogin();
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'Create an account' }));

    expect(location()).toBe('/login?mode=register');
    const heading = screen.getByRole('heading', { level: 1, name: 'Create an account' });
    expect(heading).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Log in' }));

    expect(location()).toBe('/login?mode=login');
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  });

  it('the Back button restores the previous mode', async () => {
    renderLogin();
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'Create an account' }));
    await user.click(screen.getByRole('button', { name: 'Browser back' }));

    expect(location()).toBe('/login');
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  });

  it('applies the name, email and password rules on the client (TC-UI-AUTH-05)', async () => {
    const fetchMock = stubFetch();
    renderLogin('/login?mode=register');
    const user = userEvent.setup();

    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
    expect(password).toHaveAccessibleDescription('8 to 72 characters.');
    expect(screen.getByLabelText('Name')).toHaveAttribute('autocomplete', 'name');

    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Enter your name.');
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter your email.');
    expect(screen.getByLabelText('Name')).toHaveFocus();

    await user.type(screen.getByLabelText('Name'), 'Priya Sharma');
    await user.type(screen.getByLabelText('Email'), 'priya.sharma@example.com');
    await user.type(password, 'short12');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(password).toHaveAccessibleDescription('8 to 72 characters. Use 8 to 72 characters.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  async function fillRegister() {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Name'), 'Priya Sharma');
    await user.type(screen.getByLabelText('Email'), 'priya.sharma@example.com');
    await user.type(screen.getByLabelText('Password'), 'Monsoon#2027');
    return user;
  }

  it('register maps EMAIL_TAKEN to email field; "Log in instead" keeps the email', async () => {
    stubFetch({ status: 409, body: errorBody('EMAIL_TAKEN') });
    renderLogin('/login?mode=register');

    const user = await fillRegister();
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    const email = screen.getByLabelText('Email');
    await waitFor(() =>
      expect(email).toHaveAccessibleDescription(
        'An account with this email already exists. Log in instead.',
      ),
    );
    expect(email).toBeInvalid();

    await user.click(screen.getByRole('link', { name: 'Log in instead' }));

    expect(location()).toBe('/login?mode=login');
    expect(screen.getByLabelText('Email')).toHaveValue('priya.sharma@example.com');
  });

  it('maps server details to their fields (TC-UI-AUTH-06)', async () => {
    stubFetch({
      status: 400,
      body: errorBody('VALIDATION_ERROR', 'Invalid request.', [
        { field: 'name', message: 'Name must be 100 characters or fewer.' },
      ]),
    });
    renderLogin('/login?mode=register');

    const user = await fillRegister();
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() =>
      expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(
        'Name must be 100 characters or fewer.',
      ),
    );
  });

  it('logs the new user in, goes to /events and welcomes them (TC-UI-AUTH-04)', async () => {
    const fetchMock = stubFetch({ status: 201, body: { token: 'new-token', user: priya } });
    renderLogin('/login?mode=register');

    const user = await fillRegister();
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(location()).toBe('/events'));
    const call = fetchCall(fetchMock);
    expect(call.url).toBe('/api/auth/register');
    expect(call.body).toEqual({
      name: 'Priya Sharma',
      email: 'priya.sharma@example.com',
      password: 'Monsoon#2027',
    });
    expect(localStorage.getItem('auth.token')).toBe('new-token');
    expect(screen.getByText('Welcome, Priya Sharma. Your account is ready.')).toBeInTheDocument();
  });
});
