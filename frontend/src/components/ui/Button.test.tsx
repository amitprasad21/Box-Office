import type { FormEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';

describe('Button', () => {
  it('renders a native button of type "button" by default', () => {
    render(<Button>Book</Button>);

    expect(screen.getByRole('button', { name: 'Book' })).toHaveAttribute('type', 'button');
  });

  it('passes native props through and calls onClick', async () => {
    const onClick = vi.fn();
    render(
      <Button type="submit" variant="secondary" onClick={onClick}>
        Search
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Search' });
    await userEvent.click(button);

    expect(button).toHaveAttribute('type', 'submit');
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('when pending: aria-busy, aria-disabled, the pending label and a reduced-motion-safe spinner (M14)', () => {
    render(
      <Button pending pendingLabel="Booking…">
        Confirm booking
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Booking…' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText('Confirm booking')).not.toBeInTheDocument();
    const spinner = button.querySelector('svg');
    expect(spinner).toHaveAttribute('aria-hidden', 'true');
    expect(spinner).toHaveClass('animate-spin', 'motion-reduce:animate-none');
  });

  it('when pending: stays focusable but ignores clicks and does not submit its form', async () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" pending pendingLabel="Saving…" onClick={onClick}>
          Save changes
        </Button>
      </form>,
    );

    const button = screen.getByRole('button', { name: 'Saving…' });
    await userEvent.click(button);
    button.focus();

    expect(button).not.toBeDisabled();
    expect(button).toHaveFocus();
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps its label when pending without a pendingLabel', () => {
    render(<Button pending>Log in</Button>);

    expect(screen.getByRole('button', { name: 'Log in' })).toHaveAttribute('aria-busy', 'true');
  });

  it('is natively disabled when disabled, with the label as the reason', () => {
    render(<Button disabled>Sold out</Button>);

    expect(screen.getByRole('button', { name: 'Sold out' })).toBeDisabled();
  });
});
