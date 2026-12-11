import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AddSeatsDialog } from './AddSeatsDialog';
import { arijit } from './testEvents';
import type { Event } from '../../lib/api';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { adminAuth } from '../../test/fixtures';

function renderDialog(event: Event = arijit) {
  const onClose = vi.fn();
  const utils = renderWithProviders(<AddSeatsDialog event={event} open onClose={onClose} />, {
    route: '/admin/events',
    auth: adminAuth,
  });
  const invalidate = vi.spyOn(utils.queryClient, 'invalidateQueries');
  return { ...utils, onClose, invalidate };
}

const dialog = () => screen.getByRole('dialog', { name: 'Add seats' });
const seats = () => within(dialog()).getByLabelText('Seats to add');
const submit = (user = userEvent.setup()) =>
  user.click(within(dialog()).getByRole('button', { name: 'Add seats' }));

describe('AddSeatsDialog (TC-UI-ADM-06, AC-ADM-12, DEC-055)', () => {
  it('shows the event and current seats and focuses a 1 to (100,000 − capacity) input', () => {
    renderDialog();

    expect(within(dialog()).getByText('Arijit Live · ARJ-24')).toBeInTheDocument();
    expect(within(dialog()).getByText('Currently 34 of 200 seats available')).toBeInTheDocument();
    expect(seats()).toHaveFocus();
    expect(seats()).toBeRequired();
    expect(seats()).toHaveAttribute('type', 'number');
    expect(seats()).toHaveAttribute('min', '1');
    expect(seats()).toHaveAttribute('max', '99800');
    expect(seats()).toHaveAttribute('step', '1');
  });

  it('rejects 0, fractions and amounts past the ceiling without a request', async () => {
    const fetch = stubFetch();
    renderDialog();
    const user = userEvent.setup();

    await user.type(seats(), '0');
    await submit(user);
    expect(seats()).toHaveAccessibleDescription('Enter a whole number of seats, 1 or more.');

    await user.clear(seats());
    await user.type(seats(), '2.5');
    await submit(user);
    expect(seats()).toHaveAccessibleDescription('Enter a whole number of seats, 1 or more.');

    await user.clear(seats());
    await user.type(seats(), '100001');
    await submit(user);
    expect(seats()).toHaveAccessibleDescription(
      "Capacity can't exceed 100,000. You can add up to 99,800 seats.",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('previews the new totals, posts { seats }, toasts and invalidates events', async () => {
    const fetch = stubFetch({
      status: 200,
      body: { ...arijit, capacity: 250, seatsAvailable: 84 },
    });
    const { onClose, invalidate } = renderDialog();
    const user = userEvent.setup();

    await user.type(seats(), '50');
    expect(within(dialog()).getByText('New totals: 84 of 250')).toHaveAttribute(
      'aria-live',
      'polite',
    );
    await submit(user);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const { url, method, body } = fetchCall(fetch);
    expect(method).toBe('POST');
    expect(url).toBe(`/api/events/${arijit.id}/add-seats`);
    expect(body).toEqual({ seats: 50 });
    expect(screen.getByText('Added 50 seats to Arijit Live.')).toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
  });

  it('replaces the input with the ceiling text when capacity is already 100,000', () => {
    renderDialog({ ...arijit, capacity: 100_000, seatsAvailable: 10 });

    expect(
      within(dialog()).getByText("Capacity can't exceed 100,000. You can add up to 0 seats."),
    ).toBeInTheDocument();
    expect(within(dialog()).queryByLabelText('Seats to add')).not.toBeInTheDocument();
    expect(within(dialog()).queryByRole('button', { name: 'Add seats' })).not.toBeInTheDocument();
  });

  it('maps the server ceiling 400 under Seats, with or without details', async () => {
    stubFetch(
      {
        status: 400,
        body: errorBody('VALIDATION_ERROR', 'Invalid.', [
          { field: 'seats', message: 'Total capacity cannot exceed 100,000.' },
        ]),
      },
      { status: 400, body: errorBody('VALIDATION_ERROR', 'Invalid.') },
    );
    renderDialog();
    const user = userEvent.setup();
    await user.type(seats(), '50');

    await submit(user);
    await waitFor(() =>
      expect(seats()).toHaveAccessibleDescription('Total capacity cannot exceed 100,000.'),
    );

    await submit(user);
    await waitFor(() =>
      expect(seats()).toHaveAccessibleDescription(
        "Capacity can't exceed 100,000. You can add up to 99,800 seats.",
      ),
    );
  });

  it.each([
    ['EVENT_STARTED', 409, 'This event has started and can no longer be changed.'],
    ['NOT_FOUND', 404, 'This event no longer exists. It may have been deleted.'],
  ])('shows the %s copy and refetches events', async (code, status, copy) => {
    stubFetch({ status, body: errorBody(code) });
    const { onClose, invalidate } = renderDialog();
    const user = userEvent.setup();
    await user.type(seats(), '5');

    await submit(user);

    await waitFor(() => expect(within(dialog()).getByRole('alert')).toHaveTextContent(copy));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
    expect(onClose).not.toHaveBeenCalled();
  });
});
