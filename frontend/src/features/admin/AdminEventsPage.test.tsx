import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { AdminEventsPage } from './AdminEventsPage';
import { arijit, derby, eventPage, techSummit } from './testEvents';
import { renderWithProviders } from '../../test/renderWithProviders';
import { fetchCall, stubFetch } from '../../test/fetchStub';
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
