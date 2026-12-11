import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventsPage } from './EventsPage';
import { normaliseFilters, type FilterValues } from './EventFilters';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { makeEvent, pageOf, userAuth } from '../../test/fixtures';

const blank: FilterValues = {
  name: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPriceCents: '',
  maxPriceCents: '',
};

describe('normaliseFilters (DEC-061)', () => {
  it('omits empty values and trims text', () => {
    expect(normaliseFilters(blank)).toEqual({});
    expect(normaliseFilters({ ...blank, name: '  monsoon ', venue: '   ' })).toEqual({
      name: 'monsoon',
    });
  });

  it('converts rupees to paise and local days to ISO UTC bounds (TZ Asia/Kolkata)', () => {
    expect(
      normaliseFilters({
        ...blank,
        category: 'CONCERT',
        from: '2027-01-01',
        to: '2027-01-31',
        minPriceCents: '1000',
        maxPriceCents: '2000.5',
      }),
    ).toEqual({
      category: 'CONCERT',
      from: '2026-12-31T18:30:00.000Z',
      to: '2027-01-31T18:29:59.999Z',
      minPriceCents: 100000,
      maxPriceCents: 200050,
    });
  });

  it('gives equal filters equal values, so their query keys match', () => {
    expect(normaliseFilters({ ...blank, name: 'Monsoon ' })).toEqual(
      normaliseFilters({ ...blank, name: ' Monsoon' }),
    );
  });
});

function renderPage() {
  return renderWithProviders(<EventsPage />, { auth: userAuth });
}

const search = () => screen.getByRole('button', { name: 'Search' });

describe('EventFilters on /events (T-P6.6)', () => {
  it('filters call search with normalised params (TC-UI-SRCH-01)', async () => {
    const fetchMock = stubFetch(
      { status: 200, body: pageOf([makeEvent({}, 1)]) },
      { status: 200, body: pageOf([makeEvent({}, 2)]) },
    );
    const { queryClient } = renderPage();
    const user = userEvent.setup();
    await screen.findByRole('article', { name: 'Event 1' });

    expect(screen.getByRole('search', { name: 'Filter events' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Name'), '  monsoon ');
    await user.selectOptions(screen.getByLabelText('Category'), 'CONCERT');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2027-01-01' } });
    await user.type(screen.getByLabelText('Max price (₹)'), '2000.5');
    await user.click(search());

    expect(await screen.findByRole('article', { name: 'Event 2' })).toBeInTheDocument();
    expect(fetchCall(fetchMock, 0).url).toBe('/api/events?page=1&pageSize=12');
    expect(fetchCall(fetchMock, 1).url).toBe(
      '/api/events/search?name=monsoon&category=CONCERT&from=2026-12-31T18%3A30%3A00.000Z' +
        '&maxPriceCents=200050&page=1&pageSize=12',
    );
    const key = [
      'events',
      {
        name: 'monsoon',
        category: 'CONCERT',
        from: '2026-12-31T18:30:00.000Z',
        maxPriceCents: 200050,
      },
    ];
    expect(queryClient.getQueryCache().find({ queryKey: key, exact: true })).toBeDefined();
  });

  it('checks date and price ranges on the client without a request (TC-UI-SRCH-02)', async () => {
    const fetchMock = stubFetch({ status: 200, body: pageOf([makeEvent({}, 1)]) });
    renderPage();
    const user = userEvent.setup();
    await screen.findByRole('article', { name: 'Event 1' });

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2027-02-10' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2027-02-01' } });
    await user.type(screen.getByLabelText('Min price (₹)'), '500');
    await user.type(screen.getByLabelText('Max price (₹)'), '100');
    await user.click(search());

    expect(screen.getByLabelText('To')).toHaveAccessibleDescription(
      'End date must be on or after the start date.',
    );
    expect(screen.getByLabelText('Max price (₹)')).toHaveAccessibleDescription(
      'Maximum price must be at least the minimum.',
    );
    expect(screen.getByLabelText('To')).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps server VALIDATION_ERROR details to fields (TC-UI-SRCH-04)', async () => {
    stubFetch(
      { status: 200, body: pageOf([makeEvent({}, 1)]) },
      {
        status: 400,
        body: errorBody('VALIDATION_ERROR', 'Invalid query.', [
          { field: 'from', message: 'Start date must be a valid date.' },
        ]),
      },
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findByRole('article', { name: 'Event 1' });

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2027-01-01' } });
    await user.click(search());

    await waitFor(() =>
      expect(screen.getByLabelText('From')).toHaveAccessibleDescription(
        'Start date must be a valid date.',
      ),
    );
  });

  it('shows the filtered empty copy; Clear filters resets and returns to /api/events (TC-UI-SRCH-03)', async () => {
    const fetchMock = stubFetch(
      { status: 200, body: pageOf([makeEvent({}, 1)]) },
      { status: 200, body: pageOf([], 1, 0) },
      { status: 200, body: pageOf([makeEvent({}, 1)]) },
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findByRole('article', { name: 'Event 1' });

    await user.selectOptions(screen.getByLabelText('Category'), 'SPORTS');
    await user.click(search());

    expect(
      await screen.findByRole('heading', { name: 'No events match these filters.' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Try a wider date or price range, or clear the filters.'),
    ).toBeInTheDocument();

    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
    await user.click(clearButtons[clearButtons.length - 1]);

    expect(await screen.findByRole('article', { name: 'Event 1' })).toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toHaveValue('');
    expect(fetchCall(fetchMock, 2).url).toBe('/api/events?page=1&pageSize=12');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });
});
