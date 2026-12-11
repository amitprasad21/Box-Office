import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EmptyState } from './EmptyState';
import { Button } from './ui/Button';

describe('EmptyState (DESIGN-SYSTEM §13.13)', () => {
  it('renders the heading, the body line and at most one action', () => {
    render(
      <EmptyState
        title="You haven't booked anything yet."
        body="Find an event and book your seats."
        action={<Button>Browse events</Button>}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: "You haven't booked anything yet." }),
    ).toBeInTheDocument();
    expect(screen.getByText('Find an event and book your seats.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Browse events' })).toBeInTheDocument();
  });

  it('renders without an action', () => {
    render(<EmptyState title="No upcoming events yet." body="Check back soon." />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
