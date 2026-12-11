import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminEventsPage } from './AdminEventsPage';
import { arijit, derby, eventPage, techSummit } from './testEvents';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { adminAuth } from '../../test/fixtures';
import { formatDateTime } from '../../lib/format';

function renderPage() {
  return renderWithProviders(<AdminEventsPage />, { route: '/admin/events', auth: adminAuth });
}

const row = (name: string) =>
  screen.getByRole('rowheader', { name: new RegExp(name) }).closest('tr') as HTMLElement;

describe('AdminEventsPage table (TC-UI-ADM-01, AC-ADM-08, AC-ADM-09)', () => {
  it('fetches every event, past ones included, 50 per page under the admin key', async () => {
    const fetch = stubFetch({ status: 200, body: eventPage([arijit]) });
    const { queryClient } = renderPage();

    await screen.findByRole('rowheader', { name: /Arijit Live/ });
    const { url, method } = fetchCall(fetch);
    expect(method).toBe('GET');
    expect(url).toBe('/api/events?includePast=true&page=1&pageSize=50');
    expect(queryClient.getQueryData(['events', { includePast: true }])).toBeDefined();
  });

  it('shows code, name, start, category, price, seats and status for each row', async () => {
    stubFetch({ status: 200, body: eventPage([techSummit, arijit, derby]) });
    renderPage();

    const arijitRow = await screen.findByRole('rowheader', { name: /Arijit Live/ });
    expect(arijitRow).toHaveTextContent('ARJ-24');
    const cells = within(row('Arijit Live'));
    expect(cells.getByText(formatDateTime(arijit.startsAt))).toBeInTheDocument();
    expect(cells.getAllByText('Concert').length).toBeGreaterThan(0);
    expect(cells.getByText('₹1,499.00')).toBeInTheDocument();
    expect(cells.getByText('34 / 200')).toBeInTheDocument();
    expect(cells.getByText('Upcoming')).toBeInTheDocument();

    expect(within(row('Derby Final')).getByText('Sold out')).toBeInTheDocument();
    expect(within(row('Tech Summit')).getByText('Started')).toBeInTheDocument();
    expect(screen.getByText('3 events, including past')).toBeInTheDocument();
  });

  it('offers Delete only for a started event, with the reason in text', async () => {
    stubFetch({ status: 200, body: eventPage([techSummit, arijit]) });
    renderPage();

    await screen.findByRole('rowheader', { name: /Tech Summit/ });
    const started = within(row('Tech Summit'));
    expect(started.getByText("Started events can't be edited.")).toBeInTheDocument();
    expect(started.getByRole('button', { name: 'Delete Tech Summit' })).toBeInTheDocument();
    expect(started.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    expect(started.queryByRole('button', { name: /^Add seats/ })).not.toBeInTheDocument();

    const upcoming = within(row('Arijit Live'));
    expect(upcoming.getByRole('button', { name: 'Edit Arijit Live' })).toBeInTheDocument();
    expect(upcoming.getByRole('button', { name: 'Add seats Arijit Live' })).toBeInTheDocument();
    expect(upcoming.getByRole('button', { name: 'Delete Arijit Live' })).toBeInTheDocument();
  });

  it('keeps table semantics and cell labels so rows can stack below 768 px', async () => {
    stubFetch({ status: 200, body: eventPage([arijit]) });
    renderPage();

    const table = await screen.findByRole('table', { name: 'Events, including past events' });
    const [header] = within(table).getAllByRole('rowgroup');
    // The header row is visually hidden (not removed) on narrow screens.
    expect(header.className).toContain('max-md:sr-only');
    expect(within(table).getByRole('columnheader', { name: 'Seats' })).toBeInTheDocument();
    const cells = within(row('Arijit Live')).getAllByRole('cell');
    expect(cells.map((cell) => cell.dataset.label)).toEqual([
      'Starts',
      'Category',
      'Price',
      'Seats',
      'Status',
      'Actions',
    ]);
    expect(row('Arijit Live').className).toContain('max-md:block');
  });
});

describe('AdminEventsPage states (TC-UI-ADM-08, AC-ADM-14)', () => {
  it('shows a table skeleton with hidden loading text while the first page loads', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    );
    renderPage();

    expect(screen.getByText('Loading events…')).toHaveClass('sr-only');
    expect(screen.getByText('Loading events…').closest('[aria-busy="true"]')).not.toBeNull();
  });

  it('shows the empty state with a New event action when there are no events', async () => {
    stubFetch({ status: 200, body: eventPage([]) });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'No events yet.' })).toBeInTheDocument();
    expect(screen.getByText('Create your first event to open bookings.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'New event' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the error state and retries', async () => {
    stubFetch(
      { status: 500, body: errorBody('INTERNAL_ERROR') },
      { status: 200, body: eventPage([arijit]) },
    );
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText("We couldn't load events.")).toBeInTheDocument();
    expect(
      within(alert).getByText('Something went wrong on our side. Try again in a moment.'),
    ).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('rowheader', { name: /Arijit Live/ })).toBeInTheDocument();
  });

  it('shows the permission copy on FORBIDDEN', async () => {
    stubFetch({ status: 403, body: errorBody('FORBIDDEN') });
    renderPage();

    expect(
      await screen.findByText(
        "You don't have permission to do that. If your role changed, log out and in again.",
      ),
    ).toBeInTheDocument();
  });

  it('loads more events, then says all events are shown and focuses the first new row', async () => {
    const first = Array.from({ length: 50 }, (_, i) => ({
      ...arijit,
      id: `id-${i}`,
      code: `EVT-${i}`,
      name: `Event ${i}`,
    }));
    const fetch = stubFetch(
      { status: 200, body: eventPage(first, 1, 51) },
      { status: 200, body: eventPage([derby], 2, 51) },
    );
    renderPage();

    const more = await screen.findByRole('button', { name: 'Load more events' });
    expect(screen.queryByText('All events are shown.')).not.toBeInTheDocument();
    await userEvent.click(more);

    expect(await screen.findByText('All events are shown.')).toBeInTheDocument();
    expect(fetchCall(fetch, 1).url).toBe('/api/events?includePast=true&page=2&pageSize=50');
    expect(screen.queryByRole('button', { name: 'Load more events' })).not.toBeInTheDocument();
    expect(screen.getByText('1 more event loaded.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('rowheader', { name: /Derby Final/ })).toHaveFocus(),
    );
  });

  it('says all events are shown when the first page holds them all', async () => {
    stubFetch({ status: 200, body: eventPage([arijit]) });
    renderPage();

    expect(await screen.findByText('All events are shown.')).toBeInTheDocument();
  });
});

describe('AdminEventsPage dialogs (RESPONSIVE §4.6)', () => {
  it('opens New event and returns focus to it on Cancel', async () => {
    stubFetch({ status: 200, body: eventPage([arijit]) });
    renderPage();
    await screen.findByRole('rowheader', { name: /Arijit Live/ });
    const user = userEvent.setup();

    const open = screen.getByRole('button', { name: 'New event' });
    await user.click(open);
    const dialog = screen.getByRole('dialog', { name: 'New event' });
    expect(within(dialog).getByLabelText('Code')).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(open).toHaveFocus());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens Edit for the row and returns focus to that Edit button on Escape', async () => {
    stubFetch({ status: 200, body: eventPage([arijit, derby]) });
    renderPage();
    const user = userEvent.setup();

    const edit = await screen.findByRole('button', { name: 'Edit Derby Final' });
    await user.click(edit);
    const dialog = screen.getByRole('dialog', { name: 'Edit event' });
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Derby Final');

    // jsdom does not turn Escape into the dialog's cancel event; fire it directly.
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it('opens Add seats for the row and returns focus to it on Cancel', async () => {
    stubFetch({ status: 200, body: eventPage([arijit, derby]) });
    renderPage();
    const user = userEvent.setup();

    const addSeats = await screen.findByRole('button', { name: 'Add seats Derby Final' });
    await user.click(addSeats);
    const dialog = screen.getByRole('dialog', { name: 'Add seats' });
    expect(within(dialog).getByText('Derby Final · DRB-FINAL')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(addSeats).toHaveFocus());
  });

  it('returns focus to Delete when the admin keeps the event', async () => {
    stubFetch({ status: 200, body: eventPage([arijit, derby]) });
    renderPage();
    const user = userEvent.setup();

    const remove = await screen.findByRole('button', { name: 'Delete Derby Final' });
    await user.click(remove);
    const dialog = screen.getByRole('dialog', { name: 'Delete "Derby Final"?' });

    await user.click(within(dialog).getByRole('button', { name: 'Keep event' }));
    await waitFor(() => expect(remove).toHaveFocus());
  });

  it('after a delete, the row is gone and focus is on the page heading', async () => {
    stubFetch(
      { status: 200, body: eventPage([arijit, derby]) },
      { status: 204 },
      { status: 200, body: eventPage([arijit]) },
    );
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Delete Derby Final' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete "Derby Final"?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete event' }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Manage events' })).toHaveFocus(),
    );
    expect(screen.queryByRole('rowheader', { name: /Derby Final/ })).not.toBeInTheDocument();
  });
});
