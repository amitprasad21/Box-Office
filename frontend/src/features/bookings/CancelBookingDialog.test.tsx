import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookingsPage } from './BookingsPage';
import type { Booking } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch, type StubResponse } from '../../test/fetchStub';
import { bookingA, userAuth } from '../../test/fixtures';

const upcoming: Booking = {
  ...bookingA,
  event: { ...bookingA.event, startsAt: '2099-03-14T14:00:00.000Z' },
};
const cancelled: Booking = {
  ...upcoming,
  status: 'CANCELLED',
  cancelledAt: '2026-12-12T03:40:00.000Z',
};
const list = (...items: Booking[]): StubResponse => ({ status: 200, body: { items } });

async function openDialog(...responses: StubResponse[]) {
  const fetchMock = stubFetch(list(upcoming), ...responses);
  const result = renderWithProviders(<BookingsPage />, { auth: userAuth, route: '/bookings' });
  const user = userEvent.setup();
  const card = within(await screen.findByRole('article', { name: upcoming.event.name }));
  const opener = card.getByRole('button', { name: 'Cancel booking' });
  await user.click(opener);
  const dialog = screen.getByRole('dialog', { name: 'Cancel this booking?' });
  return { ...result, fetchMock, user, card, opener, dialog: within(dialog), dialogEl: dialog };
}

describe('CancelBookingDialog (T-P6.11)', () => {
  it('cancel dialog focuses safe option first; Keep booking closes without a request (TC-UI-CAN-02)', async () => {
    const { fetchMock, user, dialog, dialogEl, opener } = await openDialog();

    expect(dialog.getByRole('button', { name: 'Keep booking' })).toHaveFocus();
    expect(dialog.getByText(`2 tickets for ${upcoming.event.name}`)).toBeInTheDocument();
    expect(dialog.getByText(formatDateTime(upcoming.event.startsAt))).toBeInTheDocument();
    expect(dialogEl).toHaveAccessibleDescription(
      "Your seats will be released to other people. This can't be undone.",
    );

    await user.click(dialog.getByRole('button', { name: 'Keep booking' }));

    await waitFor(() => expect(opener).toHaveFocus());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('posts the cancel, blocks closing while pending, toasts and refetches (TC-UI-CAN-03)', async () => {
    let release: (response: Response) => void = () => {};
    const { fetchMock, user, dialog, dialogEl, queryClient } = await openDialog();
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (release = r)));
    fetchMock.mockImplementationOnce(async () => Response.json({ items: [cancelled] }));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await user.click(dialog.getByRole('button', { name: 'Cancel booking' }));

    const call = fetchCall(fetchMock, 1);
    expect(call.url).toBe(`/api/bookings/${upcoming.id}/cancel`);
    expect(call.method).toBe('POST');
    const pending = dialog.getByRole('button', { name: 'Cancelling…' });
    expect(pending).toHaveAttribute('aria-busy', 'true');
    fireEvent(dialogEl, new Event('cancel', { cancelable: true }));
    await user.click(dialog.getByRole('button', { name: 'Keep booking' }));
    expect(dialogEl).toHaveAttribute('open');

    release(Response.json(cancelled));

    expect(await screen.findByText('Booking cancelled. 2 tickets released.')).toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['bookings', 'me'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
    const card = within(screen.getByRole('article', { name: upcoming.event.name }));
    await waitFor(() => expect(card.getByText('Cancelled')).toBeInTheDocument());
    await waitFor(() =>
      expect(card.getByRole('heading', { name: upcoming.event.name })).toHaveFocus(),
    );
  });

  it.each([
    ['ALREADY_CANCELLED', 409, 'This booking was already cancelled.'],
    ['EVENT_STARTED', 409, 'This event has started, so the booking can no longer be cancelled.'],
    ['FORBIDDEN', 403, 'You can only cancel your own bookings.'],
    ['NOT_FOUND', 404, 'This booking no longer exists.'],
  ])('%s shows its copy, offers Close and refetches (TC-UI-CAN-04)', async (code, status, copy) => {
    const { fetchMock, user, dialog } = await openDialog(
      { status, body: errorBody(code) },
      list(cancelled),
    );

    await user.click(dialog.getByRole('button', { name: 'Cancel booking' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(copy);
    expect(dialog.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument();
    // The header X is also named "Close"; the footer adds the second one.
    expect(dialog.getAllByRole('button', { name: 'Close' })).toHaveLength(2);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(fetchCall(fetchMock, 2).url).toBe('/api/bookings/me');
  });

  it('keeps Cancel booking available to retry after a network failure', async () => {
    const { fetchMock, user, dialog } = await openDialog();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await user.click(dialog.getByRole('button', { name: 'Cancel booking' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      "Can't reach the server. Check your connection and try again.",
    );
    expect(dialog.getByRole('button', { name: 'Cancel booking' })).toBeEnabled();
  });

  it('shows the internal copy for a VALIDATION_ERROR (a client bug, not user-fixable)', async () => {
    const { user, dialog } = await openDialog({ status: 400, body: errorBody('VALIDATION_ERROR') });

    await user.click(dialog.getByRole('button', { name: 'Cancel booking' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Try again in a moment.',
    );
  });
});
