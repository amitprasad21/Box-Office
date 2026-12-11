import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookButton } from './BookButton';
import { eventA } from '../../test/fixtures';

const now = new Date('2027-01-16T13:00:00.000Z');
const started = '2027-01-16T12:00:00.000Z';

describe('BookButton (TC-UI-BOOK-01..03)', () => {
  it('reads "Started" and is disabled once the event has started', () => {
    render(<BookButton event={{ ...eventA, startsAt: started }} now={now} onClick={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Started' })).toBeDisabled();
  });

  it('reads "Sold out" and is disabled with no seats left; a click does nothing', async () => {
    const onClick = vi.fn();
    render(<BookButton event={{ ...eventA, seatsAvailable: 0 }} now={now} onClick={onClick} />);

    const button = screen.getByRole('button', { name: 'Sold out' });
    expect(button).toBeDisabled();
    await userEvent.setup().click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('reads "Started" when the event has started and is sold out (DEC-061)', () => {
    render(
      <BookButton
        event={{ ...eventA, startsAt: started, seatsAvailable: 0 }}
        now={now}
        onClick={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Started' })).toBeDisabled();
  });

  it('reads "Book", is enabled and calls onClick otherwise', async () => {
    const onClick = vi.fn();
    render(<BookButton event={eventA} now={now} onClick={onClick} />);

    const button = screen.getByRole('button', { name: 'Book' });
    expect(button).toBeEnabled();
    await userEvent.setup().click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
