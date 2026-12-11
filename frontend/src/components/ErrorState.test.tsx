import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ErrorState } from './ErrorState';
import { ApiError, NetworkError } from '../lib/api';

describe('ErrorState (DESIGN-SYSTEM §13.14)', () => {
  it('is an alert with the title, the reason and a Try again button that calls onRetry', async () => {
    const onRetry = vi.fn();
    render(
      <ErrorState title="We couldn't load events." error={new NetworkError()} onRetry={onRetry} />,
    );

    const alert = screen.getByRole('alert');
    expect(within(alert).getByText("We couldn't load events.")).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it.each([
    [new NetworkError(), "Can't reach the server. Check your connection and try again."],
    [
      new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again later.'),
      'Something went wrong on our side. Try again in a moment.',
    ],
    [
      new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'),
      "You don't have permission to do that. If your role changed, log out and in again.",
    ],
  ])('maps %o to the SCREEN-SPECIFICATIONS §3.2 copy', (error, copy) => {
    render(<ErrorState title="We couldn't load events." error={error} onRetry={() => {}} />);

    expect(screen.getByText(copy)).toBeInTheDocument();
  });

  it('shows the Try again loading state while retrying', () => {
    render(
      <ErrorState
        title="We couldn't load your bookings."
        error={new NetworkError()}
        onRetry={() => {}}
        retrying
      />,
    );

    expect(screen.getByRole('button', { name: 'Try again' })).toHaveAttribute('aria-busy', 'true');
  });
});
