import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventCard } from './EventCard';
import { formatDateTime } from '../../lib/format';
import { eventA, exampleNow } from '../../test/fixtures';

function renderCard(overrides: Partial<typeof eventA> = {}, onBook = vi.fn()) {
  const event = { ...eventA, ...overrides };
  render(
    <ul>
      <EventCard event={event} now={exampleNow} onBook={onBook} />
    </ul>,
  );
  return within(screen.getByRole('article', { name: event.name }));
}

describe('EventCard (TC-UI-EVT-01, 02, 07)', () => {
  it('event card shows formatted price, date and seats', () => {
    const card = renderCard({ seatsAvailable: 34, capacity: 200 });

    expect(card.getByRole('heading', { level: 2, name: 'Monsoon Beats Live' })).toBeInTheDocument();
    expect(card.getByText('MBL-MUM-2027')).toBeInTheDocument();
    const when = formatDateTime(eventA.startsAt);
    expect(when).toMatch(/IST$/);
    expect(card.getByText(when)).toBeInTheDocument();
    expect(card.getByText('Bandra Kurla Arena, Mumbai')).toBeInTheDocument();
    expect(card.getByText('Concert')).toBeInTheDocument();
    expect(card.getByText('₹1,499.00')).toBeInTheDocument();
    expect(card.getByText('34 of 200 seats left')).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Book' })).toBeEnabled();
  });

  it('shows "Free" for a zero price', () => {
    const card = renderCard({ ticketPriceCents: 0 });

    expect(card.getByText('Free')).toBeInTheDocument();
  });

  it('warns when 10 or fewer seats are left', () => {
    const card = renderCard({ seatsAvailable: 3 });

    expect(card.getByText('Only 3 seats left')).toBeInTheDocument();
  });

  it('reads "Sold out" in the seats line, the stamp and the disabled button', () => {
    const card = renderCard({ seatsAvailable: 0 });

    expect(card.getByLabelText('Sold out', { selector: 'span' })).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Sold out' })).toBeDisabled();
    expect(card.getAllByText(/^Sold out$/i)).toHaveLength(3);
  });

  it('uses a decorative image and swaps to the category placeholder on error', () => {
    const card = renderCard();

    const image = document.querySelector('img');
    expect(image).toHaveAttribute('alt', '');
    expect(image).toHaveAttribute('src', eventA.imageUrl);
    expect(card.getAllByText('Concert')).toHaveLength(1);

    fireEvent.error(image as HTMLImageElement);

    expect(document.querySelector('img')).toBeNull();
    expect(card.getAllByText('Concert')).toHaveLength(2); // badge + placeholder
  });

  it('shows the category placeholder when there is no image', () => {
    const card = renderCard({ imageUrl: null, category: 'THEATRE' });

    expect(document.querySelector('img')).toBeNull();
    expect(card.getAllByText('Theatre')).toHaveLength(2);
  });

  it('renders markup in names as literal text', () => {
    renderCard({ name: '<script>alert(1)</script>' });

    expect(screen.getByRole('heading', { name: '<script>alert(1)</script>' })).toBeInTheDocument();
    expect(document.querySelector('script')).toBeNull();
  });

  it('calls onBook with the event from its Book button', async () => {
    const onBook = vi.fn();
    const card = renderCard({}, onBook);

    await userEvent.setup().click(card.getByRole('button', { name: 'Book' }));

    expect(onBook).toHaveBeenCalledWith(expect.objectContaining({ id: eventA.id }));
  });
});
