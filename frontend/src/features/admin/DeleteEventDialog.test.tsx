import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DeleteEventDialog } from './DeleteEventDialog';
import { arijit, techSummit } from './testEvents';
import type { Event } from '../../lib/api';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { adminAuth } from '../../test/fixtures';

function renderDialog(event: Event = arijit) {
  const onClose = vi.fn();
  const utils = renderWithProviders(<DeleteEventDialog event={event} open onClose={onClose} />, {
    route: '/admin/events',
    auth: adminAuth,
  });
  const invalidate = vi.spyOn(utils.queryClient, 'invalidateQueries');
  return { ...utils, onClose, invalidate };
}

const dialog = () => screen.getByRole('dialog');
const confirm = (user = userEvent.setup()) =>
  user.click(within(dialog()).getByRole('button', { name: 'Delete event' }));

describe('DeleteEventDialog (TC-UI-ADM-07, AC-ADM-13, DEC-057)', () => {
  it('starts on Keep event and explains that confirmed bookings will be cancelled', () => {
    renderDialog();

    expect(dialog()).toHaveAccessibleName('Delete "Arijit Live"?');
    expect(within(dialog()).getByRole('button', { name: 'Keep event' })).toHaveFocus();
    expect(dialog()).toHaveAccessibleDescription(
      "The event will be removed from the event list and search. All confirmed bookings for it will be cancelled; their seats are not restored. This can't be undone from the app.",
    );
  });

  it('says a started event keeps its bookings as history', () => {
    renderDialog(techSummit);

    expect(dialog()).toHaveAccessibleDescription(
      "The event will be removed from the event list and search. Its bookings are kept as history. This can't be undone from the app.",
    );
  });

  it('deletes on confirm, toasts, and invalidates events and my bookings (DEC-061)', async () => {
    const fetch = stubFetch({ status: 204 });
    const { onClose, invalidate } = renderDialog();

    await confirm();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const { url, method } = fetchCall(fetch);
    expect(method).toBe('DELETE');
    expect(url).toBe(`/api/events/${arijit.id}`);
    expect(
      screen.getByText('Event deleted. Its confirmed bookings were cancelled.'),
    ).toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['bookings', 'me'] });
  });

  it('uses the history copy in the toast for a started event', async () => {
    stubFetch({ status: 204 });
    const { onClose } = renderDialog(techSummit);

    await confirm();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(
      screen.getByText('Event deleted. Its bookings are kept as history.'),
    ).toBeInTheDocument();
  });

  it('shows Deleting… and blocks closing while pending', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    );
    renderDialog();

    await confirm();

    const pending = within(dialog()).getByRole('button', { name: 'Deleting…' });
    expect(pending).toHaveAttribute('aria-busy', 'true');
    expect(within(dialog()).getByRole('button', { name: 'Keep event' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('on 404 says it was already deleted, refetches and closes on Close', async () => {
    stubFetch({ status: 404, body: errorBody('NOT_FOUND') });
    const { onClose, invalidate } = renderDialog();
    const user = userEvent.setup();

    await confirm(user);

    await waitFor(() =>
      expect(within(dialog()).getByRole('alert')).toHaveTextContent(
        'This event was already deleted.',
      ),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
    expect(
      within(dialog()).queryByRole('button', { name: 'Delete event' }),
    ).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    const closeButtons = within(dialog()).getAllByRole('button', { name: 'Close' });
    await user.click(closeButtons[closeButtons.length - 1]);
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the dialog open with the copy for other errors', async () => {
    stubFetch({ status: 403, body: errorBody('FORBIDDEN') });
    renderDialog();

    await confirm();

    await waitFor(() =>
      expect(within(dialog()).getByRole('alert')).toHaveTextContent(
        "You don't have permission to do that. If your role changed, log out and in again.",
      ),
    );
    expect(within(dialog()).getByRole('button', { name: 'Delete event' })).toBeInTheDocument();
  });
});
