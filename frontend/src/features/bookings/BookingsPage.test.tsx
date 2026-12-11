import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookingsPage } from './BookingsPage';
import type { Booking } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { bookingA, userAuth } from '../../test/fixtures';

const FUTURE = '2099-03-14T14:00:00.000Z';
const PAST = '2020-03-14T14:00:00.000Z';
const CANCELLED_AT = '2026-12-12T03:40:00.000Z';

function booking(n: number, changes: Partial<Booking> = {}, event: Partial<Booking['event']> = {}) {
  return {
    ...bookingA,
    id: `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    ...changes,
    event: { ...bookingA.event, name: `Show ${n}`, code: `SHOW-${n}`, startsAt: FUTURE, ...event },
  } satisfies Booking;
}

const upcoming = booking(1);
const started = booking(2, {}, { startsAt: PAST });
const cancelled = booking(3, { status: 'CANCELLED', cancelledAt: CANCELLED_AT });
const cancelledRemoved = booking(
  4,
  { status: 'CANCELLED', cancelledAt: CANCELLED_AT },
  { isDeleted: true },
);
const startedRemoved = booking(5, {}, { startsAt: PAST, isDeleted: true });

function renderPage() {
  return renderWithProviders(<BookingsPage />, { auth: userAuth, route: '/bookings' });
}

const card = (name: string) => within(screen.getByRole('article', { name }));

describe('BookingsPage: list (T-P6.10)', () => {
  it("lists bookings in API order from /api/bookings/me under ['bookings','me'] (TC-UI-MYB-01)", async () => {
    const fetchMock = stubFetch({ status: 200, body: { items: [upcoming, started, cancelled] } });
    const { queryClient } = renderPage();

    const articles = await screen.findAllByRole('article');
    expect(
      articles.map((a) => a.getAttribute('aria-labelledby') && a.textContent?.slice(0, 6)),
    ).toEqual(['Show 1', 'Show 2', 'Show 3']);
    expect(fetchCall(fetchMock).url).toBe('/api/bookings/me');
    expect(
      queryClient.getQueryCache().find({ queryKey: ['bookings', 'me'], exact: true }),
    ).toBeDefined();
    expect(screen.getByText('3 bookings')).toBeInTheDocument();

    const first = card('Show 1');
    expect(first.getByRole('heading', { level: 2, name: 'Show 1' })).toBeInTheDocument();
    expect(first.getByText('2 tickets × ₹1,499.00')).toBeInTheDocument();
    expect(first.getByText('₹2,998.00')).toBeInTheDocument();
    expect(first.getByText(`Booked ${formatDateTime(upcoming.createdAt)}`)).toBeInTheDocument();
    expect(first.getByText('SHOW-1')).toBeInTheDocument();
    expect(first.getByText(new RegExp(upcoming.event.venue))).toBeInTheDocument();
  });

  it('shows status badges and reasons as text; Cancel only when eligible (TC-UI-MYB-02, TC-UI-CAN-01)', async () => {
    stubFetch({
      status: 200,
      body: { items: [upcoming, started, cancelled, cancelledRemoved, startedRemoved] },
    });
    renderPage();
    await screen.findAllByRole('article');

    expect(card('Show 1').getByText('Confirmed')).toBeInTheDocument();
    expect(card('Show 1').getByRole('button', { name: 'Cancel booking' })).toBeEnabled();

    expect(card('Show 2').getByText('Confirmed')).toBeInTheDocument();
    expect(card('Show 2').getByText('Event has started')).toBeInTheDocument();

    const cancelledLine = `Cancelled ${formatDateTime(CANCELLED_AT)}`;
    expect(card('Show 3').getByText('Cancelled')).toBeInTheDocument();
    expect(card('Show 3').getByText(cancelledLine)).toBeInTheDocument();
    expect(card('Show 3').queryByText('Event removed')).not.toBeInTheDocument();

    expect(card('Show 4').getByText('Cancelled')).toBeInTheDocument();
    expect(card('Show 4').getByText('Event removed')).toBeInTheDocument();
    expect(card('Show 4').getByText(cancelledLine)).toBeInTheDocument();

    expect(card('Show 5').getByText('Confirmed')).toBeInTheDocument();
    expect(card('Show 5').getByText('Event removed')).toBeInTheDocument();
    expect(card('Show 5').getByText('Event has started')).toBeInTheDocument();

    expect(screen.getAllByRole('button', { name: 'Cancel booking' })).toHaveLength(1);
  });
});

describe('BookingsPage: states (TC-UI-MYB-03)', () => {
  it('shows 3 skeletons in a busy region while loading', () => {
    const fetchMock = stubFetch();
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    renderPage();

    const region = screen.getByText('Loading your bookings…').closest('[aria-busy]');
    expect(region).toHaveAttribute('aria-busy', 'true');
    expect(within(region as HTMLElement).getAllByRole('listitem', { hidden: true })).toHaveLength(
      3,
    );
  });

  it('shows the empty state with Browse events', async () => {
    stubFetch({ status: 200, body: { items: [] } });
    renderPage();

    expect(
      await screen.findByRole('heading', { name: "You haven't booked anything yet." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Browse upcoming events and book your first seats.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/events');
  });

  it('shows the error state and Try again refetches', async () => {
    stubFetch(
      { status: 500, body: errorBody('INTERNAL_ERROR') },
      { status: 200, body: { items: [upcoming] } },
    );
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't load your bookings.");

    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('article', { name: 'Show 1' })).toBeInTheDocument();
    expect(screen.getByText('1 booking')).toBeInTheDocument();
  });
});
