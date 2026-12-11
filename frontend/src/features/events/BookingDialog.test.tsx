import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookingDialog } from './BookingDialog';
import { EventsPage } from './EventsPage';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { Route, Routes, useLocation } from 'react-router';
import { formatDateTime } from '../../lib/format';
import { bookingA, eventA, pageOf, userAuth } from '../../test/fixtures';

const event = { ...eventA, seatsAvailable: 3 };

function renderDialog(onClose = vi.fn()) {
  const result = renderWithProviders(<BookingDialog event={event} open onClose={onClose} />, {
    auth: userAuth,
  });
  return { ...result, onClose, dialog: screen.getByRole('dialog', { name: event.name }) };
}

const tickets = () => screen.getByLabelText('Tickets');
const confirm = () => screen.getByRole('button', { name: 'Confirm booking' });

async function setTickets(value: string) {
  const user = userEvent.setup();
  await user.clear(tickets());
  if (value) await user.type(tickets(), value);
  return user;
}

describe('BookingDialog: opening, stepper and total (T-P6.7)', () => {
  it('opens from Book with the event details and focuses Tickets (TC-UI-BOOK-01)', async () => {
    stubFetch({ status: 200, body: pageOf([event]) });
    renderWithProviders(<EventsPage />, { auth: userAuth });

    const card = within(await screen.findByRole('article', { name: event.name }));
    await userEvent.setup().click(card.getByRole('button', { name: 'Book' }));

    const dialog = await screen.findByRole('dialog', { name: event.name });
    expect(dialog).toHaveAttribute('open');
    expect(within(dialog).getByText(event.description as string)).toBeInTheDocument();
    expect(within(dialog).getByText(new RegExp(event.venue))).toBeInTheDocument();
    expect(tickets()).toHaveFocus();
  });

  it('defaults to 1 and steps between 1 and seatsAvailable with a live total (TC-UI-BOOK-04)', async () => {
    renderDialog();
    const user = userEvent.setup();

    expect(tickets()).toHaveValue(1);
    expect(tickets()).toHaveAttribute('min', '1');
    expect(tickets()).toHaveAttribute('max', '3');
    const total = screen.getByText('₹1,499.00', { selector: '[aria-live="polite"] *' });
    expect(total).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Decrease tickets' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Increase tickets' }));
    await user.click(screen.getByRole('button', { name: 'Increase tickets' }));

    expect(tickets()).toHaveValue(3);
    expect(screen.getByRole('button', { name: 'Increase tickets' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Decrease tickets' })).toBeEnabled();
    expect(
      screen.getByText('₹4,497.00', { selector: '[aria-live="polite"] *' }),
    ).toBeInTheDocument();
  });

  it('validates the typed value with the exact copy and sends nothing (TC-UI-BOOK-05)', async () => {
    const fetchMock = stubFetch();
    renderDialog();

    let user = await setTickets('0');
    await user.click(confirm());
    expect(tickets()).toHaveAccessibleDescription('Enter a whole number of tickets, 1 or more.');
    expect(tickets()).toBeInvalid();

    user = await setTickets('1.5');
    await user.click(confirm());
    expect(tickets()).toHaveAccessibleDescription('Enter a whole number of tickets, 1 or more.');

    user = await setTickets('4');
    await user.click(confirm());
    expect(tickets()).toHaveAccessibleDescription('Only 3 seats are left.');

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('BookingDialog: request and pending (T-P6.7)', () => {
  it('posts { tickets } and blocks closing while pending (TC-UI-BOOK-06)', async () => {
    const fetchMock = stubFetch();
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    const { onClose, dialog } = renderDialog();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Increase tickets' }));
    await user.click(confirm());

    const call = fetchCall(fetchMock);
    expect(call.url).toBe(`/api/events/${event.id}/book`);
    expect(call.method).toBe('POST');
    expect(call.rawBody).toBe('{"tickets":2}');

    const pending = screen.getByRole('button', { name: 'Booking…' });
    expect(pending).toHaveAttribute('aria-busy', 'true');
    expect(pending).toHaveAttribute('aria-disabled', 'true');

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(pending);

    expect(onClose).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('BookingDialog: errors (T-P6.7)', () => {
  it('INSUFFICIENT_SEATS refreshes seats, re-clamps max and ends at sold out (TC-UI-BOOK-08)', async () => {
    const fetchMock = stubFetch(
      { status: 200, body: pageOf([event]) },
      { status: 409, body: errorBody('INSUFFICIENT_SEATS') },
      { status: 200, body: pageOf([{ ...event, seatsAvailable: 1 }]) },
      { status: 409, body: errorBody('INSUFFICIENT_SEATS') },
      { status: 200, body: pageOf([{ ...event, seatsAvailable: 0 }]) },
    );
    renderWithProviders(<EventsPage />, { auth: userAuth });
    const user = userEvent.setup();
    const card = within(await screen.findByRole('article', { name: event.name }));
    await user.click(card.getByRole('button', { name: 'Book' }));

    await setTickets('3');
    await user.click(confirm());

    const dialog = within(screen.getByRole('dialog', { name: event.name }));
    await waitFor(() => expect(tickets()).toHaveAttribute('max', '1'));
    expect(dialog.getByRole('alert')).toHaveTextContent(
      'Not enough seats left for that many tickets. Seat counts have been updated; choose fewer tickets.',
    );
    expect(tickets()).toHaveValue(3); // never silently changed
    expect(tickets()).toHaveAccessibleDescription('Only 1 seat is left.');
    expect(fetchCall(fetchMock, 2).url).toBe('/api/events?page=1&pageSize=12');

    await setTickets('1');
    await user.click(confirm());

    expect(await dialog.findByText('This event just sold out.')).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Confirm booking' })).not.toBeInTheDocument();
  });

  it.each([
    ['EVENT_STARTED', 409, "This event has already started and can't be booked."],
    ['NOT_FOUND', 404, 'This event is no longer available.'],
  ])(
    '%s shows its copy, invalidates events and hides Confirm (TC-UI-BOOK-09)',
    async (code, status, copy) => {
      stubFetch({ status, body: errorBody(code) });
      const { queryClient } = renderDialog();
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

      await userEvent.setup().click(confirm());

      expect(await screen.findByRole('alert')).toHaveTextContent(copy);
      expect(screen.queryByRole('button', { name: 'Confirm booking' })).not.toBeInTheDocument();
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
    },
  );

  it('keeps Confirm available after a network failure (TC-UI-BOOK-10)', async () => {
    const fetchMock = stubFetch();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderDialog();

    await userEvent.setup().click(confirm());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Can't reach the server. Check your connection and try again.",
    );
    expect(confirm()).toBeEnabled();
    expect(confirm()).not.toHaveAttribute('aria-disabled');
  });

  it('keeps Confirm available after a 500', async () => {
    stubFetch({ status: 500, body: errorBody('INTERNAL_ERROR') });
    renderDialog();

    await userEvent.setup().click(confirm());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Try again in a moment.',
    );
    expect(confirm()).toBeEnabled();
  });
});

describe('BookingDialog: success state (T-P6.8)', () => {
  // A server total that differs from price × tickets proves the UI shows the response.
  const created = { ...bookingA, totalPriceCents: 300000 };

  function Probe() {
    return <output aria-label="location">{useLocation().pathname}</output>;
  }

  it('booking success shows server total and moves focus (TC-UI-BOOK-07)', async () => {
    stubFetch({ status: 201, body: created });
    const { queryClient } = renderDialog();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Increase tickets' }));
    await user.click(confirm());

    const heading = await screen.findByRole('heading', { name: "You're booked" });
    await waitFor(() => expect(heading).toHaveFocus());
    const dialog = within(screen.getByRole('dialog', { name: "You're booked" }));
    expect(dialog.getByText('2 tickets · Monsoon Beats Live')).toBeInTheDocument();
    expect(dialog.getByText('Total')).toBeInTheDocument();
    expect(dialog.getByText('₹3,000.00')).toBeInTheDocument();
    expect(dialog.getByText(`Booked on ${formatDateTime(created.createdAt)}`)).toBeInTheDocument();
    expect(dialog.getByText(created.event.code)).toBeInTheDocument();
    expect(dialog.queryByText(/paid/i)).not.toBeInTheDocument();
    expect(dialog.queryByLabelText('Tickets')).not.toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['bookings', 'me'] });
  });

  it('"View my bookings" closes and goes to /bookings', async () => {
    stubFetch({ status: 201, body: created });
    const onClose = vi.fn();
    renderWithProviders(
      <>
        <Routes>
          <Route path="*" element={<BookingDialog event={event} open onClose={onClose} />} />
        </Routes>
        <Probe />
      </>,
      { auth: userAuth },
    );
    const user = userEvent.setup();

    await user.click(confirm());
    await user.click(await screen.findByRole('button', { name: 'View my bookings' }));

    expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent('/bookings');
    expect(onClose).toHaveBeenCalled();
  });

  it('"Done" closes and returns focus to the card\'s Book button', async () => {
    stubFetch(
      { status: 200, body: pageOf([event]) },
      { status: 201, body: { ...bookingA, tickets: 1, totalPriceCents: 149900 } },
      { status: 200, body: pageOf([{ ...event, seatsAvailable: 2 }]) },
    );
    renderWithProviders(<EventsPage />, { auth: userAuth });
    const user = userEvent.setup();
    const card = within(await screen.findByRole('article', { name: event.name }));
    await user.click(card.getByRole('button', { name: 'Book' }));
    await user.click(confirm());

    await user.click(await screen.findByRole('button', { name: 'Done' }));

    await waitFor(() => expect(card.getByRole('button', { name: 'Book' })).toHaveFocus());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(card.getByText('2 of 500 seats left')).toBeInTheDocument();
  });
});
