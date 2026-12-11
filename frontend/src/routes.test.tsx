import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { useLocation } from 'react-router';
import { AppRoutes } from './routes';
import { renderWithProviders } from './test/renderWithProviders';
import { adminAuth, userAuth } from './test/fixtures';

function LocationProbe() {
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname;
  return (
    <output aria-label="location">
      {location.pathname}
      {from ? ` from ${from}` : ''}
    </output>
  );
}

function renderAt(route: string, auth?: typeof userAuth) {
  return renderWithProviders(
    <>
      <AppRoutes />
      <LocationProbe />
    </>,
    { route, auth },
  );
}

const location = () => screen.getByRole('status', { name: 'location' }).textContent;

describe('route guards (TC-UI-AUTH-08)', () => {
  it.each(['/events', '/bookings', '/admin/events'])(
    'sends a visitor at %s to /login, remembering the requested location',
    (path) => {
      renderAt(path);

      expect(location()).toBe(`/login from ${path}`);
      expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    },
  );

  it('shows /login to a visitor', () => {
    renderAt('/login');

    expect(location()).toBe('/login');
  });

  it('sends an authenticated user at /login to /events', () => {
    renderAt('/login', userAuth);

    expect(location()).toBe('/events');
    expect(screen.getByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument();
  });

  it('redirects / to /events', () => {
    renderAt('/', userAuth);

    expect(location()).toBe('/events');
  });

  it('redirects an unknown path to / and on to /events when logged in', () => {
    renderAt('/no/such/page', userAuth);

    expect(location()).toBe('/events');
  });

  it('redirects an unknown path to /login when logged out', () => {
    renderAt('/no/such/page');

    expect(location()).toMatch(/^\/login/);
  });

  it('sends a USER at /admin/events to /events', () => {
    renderAt('/admin/events', userAuth);

    expect(location()).toBe('/events');
  });

  it('shows /admin/events to an ADMIN', () => {
    renderAt('/admin/events', adminAuth);

    expect(location()).toBe('/admin/events');
    expect(screen.getByRole('heading', { level: 1, name: 'Manage events' })).toBeInTheDocument();
  });

  it('shows /bookings to an authenticated user', () => {
    renderAt('/bookings', userAuth);

    expect(screen.getByRole('heading', { level: 1, name: 'My bookings' })).toBeInTheDocument();
  });
});

describe('page titles (WCAG 2.4.2)', () => {
  it.each([
    ['/login', undefined, 'Log in · Box Office'],
    ['/events', userAuth, 'Upcoming events · Box Office'],
    ['/bookings', userAuth, 'My bookings · Box Office'],
    ['/admin/events', adminAuth, 'Manage events · Box Office'],
  ])('sets document.title on %s', (route, auth, title) => {
    renderAt(route, auth);

    expect(document.title).toBe(title);
  });
});
