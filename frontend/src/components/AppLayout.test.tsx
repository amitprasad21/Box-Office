import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '../routes';
import { renderWithProviders } from '../test/renderWithProviders';
import { adminAuth, userAuth } from '../test/fixtures';

const renderShell = (route: string, auth = userAuth) =>
  renderWithProviders(<AppRoutes />, { route, auth });

const mainNav = () => screen.getByRole('navigation', { name: 'Main' });

describe('AppLayout navigation (TC-UI-AUTH-10)', () => {
  it('shows the Box Office wordmark linking to /events', () => {
    renderShell('/bookings');

    expect(screen.getByRole('link', { name: 'Box Office' })).toHaveAttribute('href', '/events');
  });

  it('shows Events and My bookings to a USER, without Manage events or the Admin label', () => {
    renderShell('/events');

    expect(within(mainNav()).getByRole('link', { name: 'Events' })).toHaveAttribute(
      'href',
      '/events',
    );
    expect(within(mainNav()).getByRole('link', { name: 'My bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
    expect(screen.queryByRole('link', { name: 'Manage events' })).not.toBeInTheDocument();
    expect(screen.getByText('Priya Sharma')).toBeInTheDocument();
    expect(screen.queryByText('Admin')).not.toBeInTheDocument();
  });

  it('adds Manage events and the Admin label for an ADMIN', () => {
    renderShell('/events', adminAuth);

    expect(within(mainNav()).getByRole('link', { name: 'Manage events' })).toHaveAttribute(
      'href',
      '/admin/events',
    );
    expect(screen.getByText('Site Admin')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();
  });

  it('marks the current page link with aria-current="page"', () => {
    renderShell('/bookings');

    expect(within(mainNav()).getByRole('link', { name: 'My bookings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(mainNav()).getByRole('link', { name: 'Events' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('Log out ends the session and shows /login', async () => {
    renderShell('/events');

    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));

    expect(localStorage.getItem('auth.token')).toBeNull();
    expect(localStorage.getItem('auth.user')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('makes "Skip to main content" the first focusable element, targeting <main id="main">', async () => {
    renderShell('/events');

    await userEvent.tab();

    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skip).toHaveFocus();
    expect(skip).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });
});

describe('AppLayout menu below lg', () => {
  it('the Menu button toggles aria-expanded and controls the menu', async () => {
    renderShell('/events');
    const menu = screen.getByRole('button', { name: 'Menu' });

    expect(menu).toHaveAttribute('aria-expanded', 'false');
    const controlled = document.getElementById(menu.getAttribute('aria-controls') ?? '');
    expect(controlled).not.toBeNull();

    await userEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  it('Escape closes the open menu and returns focus to the Menu button', async () => {
    renderShell('/events');
    const menu = screen.getByRole('button', { name: 'Menu' });
    await userEvent.click(menu);
    within(mainNav()).getByRole('link', { name: 'My bookings' }).focus();

    await userEvent.keyboard('{Escape}');

    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(menu).toHaveFocus();
  });

  it('closes the menu after navigating', async () => {
    renderShell('/events');
    const menu = screen.getByRole('button', { name: 'Menu' });
    await userEvent.click(menu);

    await userEvent.click(within(mainNav()).getByRole('link', { name: 'My bookings' }));

    expect(screen.getByRole('heading', { level: 1, name: 'My bookings' })).toBeInTheDocument();
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });
});
