import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventFormDialog } from './EventFormDialog';
import { arijit } from './testEvents';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { adminAuth } from '../../test/fixtures';

function renderCreate() {
  const onClose = vi.fn();
  const utils = renderWithProviders(<EventFormDialog mode="create" open onClose={onClose} />, {
    route: '/admin/events',
    auth: adminAuth,
  });
  const invalidate = vi.spyOn(utils.queryClient, 'invalidateQueries');
  return { ...utils, onClose, invalidate };
}

const field = (label: string | RegExp) => screen.getByLabelText(label);
const dialog = () => screen.getByRole('dialog');

async function fillValidCreate() {
  const user = userEvent.setup();
  await user.type(field('Code'), ' arj-24 ');
  await user.type(field('Name'), 'Arijit Live');
  await user.type(field('Venue'), 'Bandra Kurla Arena, Mumbai');
  await user.selectOptions(field('Category'), 'CONCERT');
  fireEvent.change(field('Starts at'), { target: { value: '2099-03-14T19:30' } });
  await user.type(field('Ticket price (₹)'), '1499.00');
  await user.type(field('Capacity'), '200');
  return user;
}

const submit = (user = userEvent.setup()) =>
  user.click(within(dialog()).getByRole('button', { name: 'Create event' }));

describe('EventFormDialog: create (TC-UI-ADM-02, TC-UI-ADM-04, AC-ADM-10)', () => {
  it('declares the client rules of BR-20 and BR-21 on every field and focuses Code', () => {
    renderCreate();

    expect(within(dialog()).getByRole('heading', { name: 'New event' })).toBeInTheDocument();
    const code = field('Code');
    expect(code).toHaveFocus();
    expect(code).toBeRequired();
    expect(code).toHaveAttribute('minLength', '3');
    expect(code).toHaveAttribute('maxLength', '20');
    expect(code).toHaveAttribute('autoCapitalize', 'characters');
    expect(field('Name')).toHaveAttribute('maxLength', '120');
    expect(field('Venue')).toHaveAttribute('maxLength', '120');
    expect(field('Category')).toBeRequired();
    expect(field('Starts at')).toHaveAttribute('type', 'datetime-local');
    expect(field('Starts at')).toHaveAttribute('min');
    expect(field('Starts at')).toHaveAccessibleDescription(/^Your time zone: /);
    const price = field('Ticket price (₹)');
    expect(price).toHaveAttribute('min', '0');
    expect(price).toHaveAttribute('max', '100000');
    expect(price).toHaveAttribute('step', '0.01');
    const capacity = field('Capacity');
    expect(capacity).toHaveAttribute('min', '1');
    expect(capacity).toHaveAttribute('max', '100000');
    expect(capacity).toHaveAttribute('step', '1');
    expect(field('Image URL')).toHaveAttribute('type', 'url');
    expect(field('Image URL')).toHaveAttribute('maxLength', '2048');
    expect(field('Description')).toHaveAttribute('maxLength', '2000');
    expect(within(dialog()).getByText('0/2000')).toBeInTheDocument();
  });

  it('shows the field copy and sends nothing when client rules fail', async () => {
    const fetch = stubFetch();
    renderCreate();
    const user = userEvent.setup();

    await user.type(field('Code'), 'ab');
    await user.type(field('Capacity'), '0');
    await user.type(field('Image URL'), 'ftp://x');
    await submit(user);

    expect(field('Code')).toHaveAccessibleDescription(/Use 3 to 20 letters, digits or hyphens\./);
    expect(field('Code')).toHaveFocus();
    expect(field('Name')).toHaveAccessibleDescription(
      'Enter the event name (up to 120 characters).',
    );
    expect(field('Venue')).toHaveAccessibleDescription('Enter the venue (up to 120 characters).');
    expect(field('Category')).toHaveAccessibleDescription('Choose a category.');
    expect(field('Starts at')).toHaveAccessibleDescription(
      /Choose a date and time in the future\./,
    );
    expect(field('Ticket price (₹)')).toHaveAccessibleDescription(
      'Enter a price from ₹0 to ₹1,00,000.',
    );
    expect(field('Capacity')).toHaveAccessibleDescription(
      'Enter a whole number from 1 to 100,000.',
    );
    expect(field('Image URL')).toHaveAccessibleDescription(
      'Enter a full web address starting with http:// or https://.',
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects a start time in the past before sending', async () => {
    const fetch = stubFetch();
    renderCreate();
    const user = await fillValidCreate();
    fireEvent.change(field('Starts at'), { target: { value: '2020-01-01T10:00' } });

    await submit(user);

    expect(field('Starts at')).toHaveAccessibleDescription(
      /Choose a date and time in the future\./,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('posts the create shape: trimmed code, paise, ISO UTC, no empty optionals', async () => {
    const fetch = stubFetch({ status: 201, body: arijit });
    const { onClose, invalidate } = renderCreate();
    const user = await fillValidCreate();

    await submit(user);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const { url, method, body } = fetchCall(fetch);
    expect(method).toBe('POST');
    expect(url).toBe('/api/events');
    expect(body).toEqual({
      code: 'arj-24',
      name: 'Arijit Live',
      venue: 'Bandra Kurla Arena, Mumbai',
      category: 'CONCERT',
      startsAt: '2099-03-14T14:00:00.000Z',
      ticketPriceCents: 149900,
      capacity: 200,
    });
    expect(screen.getByText('Event created.')).toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
  });

  it('sends a typed description and image URL, and converts paise with string arithmetic', async () => {
    const fetch = stubFetch({ status: 201, body: arijit });
    const { onClose } = renderCreate();
    const user = await fillValidCreate();
    await user.clear(field('Ticket price (₹)'));
    await user.type(field('Ticket price (₹)'), '0.29');
    await user.type(field('Image URL'), 'https://images.example.com/a.jpg');
    await user.type(field('Description'), 'Film songs.');
    expect(within(dialog()).getByText('11/2000')).toBeInTheDocument();

    await submit(user);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(fetchCall(fetch).body).toMatchObject({
      ticketPriceCents: 29,
      imageUrl: 'https://images.example.com/a.jpg',
      description: 'Film songs.',
    });
  });

  it('shows Saving… and blocks the form while the request is pending', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    );
    renderCreate();
    const user = await fillValidCreate();

    await submit(user);

    const pending = await within(dialog()).findByRole('button', { name: 'Saving…' });
    expect(pending).toHaveAttribute('aria-busy', 'true');
    expect(field('Name')).toHaveAttribute('readOnly');
    expect(within(dialog()).getByRole('button', { name: 'Close' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});

describe('EventFormDialog: create errors (TC-UI-ADM-03)', () => {
  it('shows EVENT_CODE_TAKEN under Code and keeps the values', async () => {
    stubFetch({ status: 409, body: errorBody('EVENT_CODE_TAKEN') });
    const { onClose } = renderCreate();
    const user = await fillValidCreate();

    await submit(user);

    await waitFor(() =>
      expect(field('Code')).toHaveAccessibleDescription(
        /This event code is already in use\. Choose another\./,
      ),
    );
    expect(field('Code')).toBeInvalid();
    expect(field('Code')).toHaveFocus();
    expect(field('Name')).toHaveValue('Arijit Live');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('maps VALIDATION_ERROR details to fields, ticketPriceCents to the price field', async () => {
    stubFetch({
      status: 400,
      body: errorBody('VALIDATION_ERROR', 'Some fields are invalid.', [
        { field: 'ticketPriceCents', message: 'Price must be at most ₹1,00,000.' },
        { field: 'startsAt', message: 'Start time must be in the future.' },
      ]),
    });
    renderCreate();
    const user = await fillValidCreate();

    await submit(user);

    await waitFor(() =>
      expect(field('Ticket price (₹)')).toHaveAccessibleDescription(
        'Price must be at most ₹1,00,000.',
      ),
    );
    expect(field('Starts at')).toHaveAccessibleDescription(/Start time must be in the future\./);
    expect(within(dialog()).getByRole('alert')).toBeEmptyDOMElement();
  });

  it('puts unmatched details and other errors in the form alert', async () => {
    stubFetch(
      {
        status: 400,
        body: errorBody('VALIDATION_ERROR', 'Invalid.', [{ field: 'body', message: 'Bad.' }]),
      },
      { status: 403, body: errorBody('FORBIDDEN') },
    );
    renderCreate();
    const user = await fillValidCreate();

    await submit(user);
    const alert = within(dialog()).getByRole('alert');
    await waitFor(() => expect(alert).toHaveTextContent('Some fields need attention.'));

    await submit(user);
    await waitFor(() =>
      expect(alert).toHaveTextContent(
        "You don't have permission to do that. If your role changed, log out and in again.",
      ),
    );
  });

  it('clears a field error when that field changes', async () => {
    stubFetch({ status: 409, body: errorBody('EVENT_CODE_TAKEN') });
    renderCreate();
    const user = await fillValidCreate();
    await submit(user);
    await waitFor(() => expect(field('Code')).toBeInvalid());

    await user.clear(field('Code'));
    await user.type(field('Code'), 'ARJ-25');

    expect(field('Code')).not.toBeInvalid();
  });
});
