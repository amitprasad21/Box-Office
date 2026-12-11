import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventsPage } from './EventsPage';
import { renderWithProviders } from '../../test/renderWithProviders';
import { errorBody, fetchCall, stubFetch } from '../../test/fetchStub';
import { adminAuth, makeEvent, pageOf, userAuth } from '../../test/fixtures';

const firstTwelve = Array.from({ length: 12 }, (_, i) => makeEvent({}, i + 1));
const thirteenth = makeEvent({}, 13);

function renderPage(auth = userAuth) {
  return renderWithProviders(<EventsPage />, { auth });
}

describe('EventsPage: list and states (T-P6.5)', () => {
  it("lists events from /api/events?page=1&pageSize=12 under ['events', {}]", async () => {
    const fetchMock = stubFetch({ status: 200, body: pageOf(firstTwelve, 1, 30) });
    const { queryClient } = renderPage();

    expect(await screen.findAllByRole('article')).toHaveLength(12);
    expect(fetchCall(fetchMock).url).toBe('/api/events?page=1&pageSize=12');
    expect(
      queryClient.getQueryCache().find({ queryKey: ['events', {}], exact: true }),
    ).toBeDefined();
    expect(screen.getByText('Showing 12 of 30 events')).toBeInTheDocument();
  });

  it('shows 6 skeleton cards in a busy region while loading (TC-UI-EVT-03)', () => {
    const fetchMock = stubFetch();
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    renderPage();

    const status = screen.getByText('Loading events…');
    const region = status.closest('[aria-busy]');
    expect(region).toHaveAttribute('aria-busy', 'true');
    const skeletons = within(region as HTMLElement).getAllByRole('listitem', { hidden: true });
    expect(skeletons).toHaveLength(6);
    for (const skeleton of skeletons) expect(skeleton).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows the empty copy without filters; only an admin gets "Create an event" (TC-UI-EVT-04)', async () => {
    stubFetch({ status: 200, body: pageOf([], 1, 0) });
    const first = renderPage();

    expect(await screen.findByRole('heading', { name: 'No upcoming events yet.' })).toBeVisible();
    expect(
      screen.getByText("New events will appear here as soon as they're announced."),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Create an event' })).not.toBeInTheDocument();
    first.unmount();
    localStorage.clear();

    stubFetch({ status: 200, body: pageOf([], 1, 0) });
    renderPage(adminAuth);

    expect(await screen.findByRole('link', { name: 'Create an event' })).toHaveAttribute(
      'href',
      '/admin/events',
    );
  });

  it('shows the error state and Try again refetches (TC-UI-EVT-05)', async () => {
    stubFetch(
      { status: 500, body: errorBody('INTERNAL_ERROR') },
      { status: 200, body: pageOf([makeEvent({}, 1)]) },
    );
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("We couldn't load events.");
    expect(alert).toHaveTextContent('Something went wrong on our side. Try again in a moment.');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('article', { name: 'Event 1' })).toBeInTheDocument();
  });

  it('Load more appends the next page, announces it and ends the list (TC-UI-EVT-06)', async () => {
    const fetchMock = stubFetch(
      { status: 200, body: pageOf(firstTwelve, 1, 13) },
      { status: 200, body: pageOf([thirteenth], 2, 13) },
    );
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Load more events' }));

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(13));
    expect(fetchCall(fetchMock, 1).url).toBe('/api/events?page=2&pageSize=12');
    expect(screen.getByText('1 more event loaded.')).toBeInTheDocument();
    expect(screen.getByText("That's every upcoming event.")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more events' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Event 13' })).toHaveFocus();
  });

  it('keeps the loaded cards when Load more fails', async () => {
    const fetchMock = stubFetch(
      { status: 200, body: pageOf(firstTwelve, 1, 13) },
      { status: 500, body: errorBody('INTERNAL_ERROR') },
      { status: 200, body: pageOf([thirteenth], 2, 13) },
    );
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Load more events' }));

    expect(await screen.findByText("Couldn't load more events.")).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(12);

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(13));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
