import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Badge, type StatusBadgeVariant } from './Badge';
import type { Category } from '../../lib/api';

describe('Badge: status is never colour alone (DESIGN-SYSTEM §13.9)', () => {
  it.each<[StatusBadgeVariant, string]>([
    ['confirmed', 'Confirmed'],
    ['cancelled', 'Cancelled'],
    ['soldOut', 'Sold out'],
    ['started', 'Started'],
    ['upcoming', 'Upcoming'],
    ['eventRemoved', 'Event removed'],
  ])('%s renders the text "%s"', (variant, text) => {
    render(<Badge variant={variant} />);

    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it.each<[Category, string]>([
    ['CONCERT', 'Concert'],
    ['CONFERENCE', 'Conference'],
    ['SPORTS', 'Sports'],
    ['THEATRE', 'Theatre'],
    ['COMEDY', 'Comedy'],
    ['OTHER', 'Other'],
  ])('category %s renders "%s"', (category, text) => {
    render(<Badge variant="category" category={category} />);

    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('lets children replace the default text', () => {
    render(<Badge variant="cancelled">Cancelled 14 Mar</Badge>);

    expect(screen.getByText('Cancelled 14 Mar')).toBeInTheDocument();
  });

  it('hides its icon from assistive tech and is not focusable', () => {
    const { container } = render(<Badge variant="confirmed" />);

    const badge = container.firstElementChild as HTMLElement;
    expect(badge.tagName).toBe('SPAN');
    expect(badge).not.toHaveAttribute('tabindex');
    expect(badge.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
