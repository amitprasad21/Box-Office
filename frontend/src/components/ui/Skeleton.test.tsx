import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Skeleton } from './Skeleton';

describe('Skeleton (DESIGN-SYSTEM §13.12)', () => {
  it('is hidden from assistive tech', () => {
    const { container } = render(<Skeleton className="h-5 w-3/4" />);

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('pulses (M5) except under reduced motion, with the caller shaping it', () => {
    const { container } = render(<Skeleton className="h-5 w-3/4" />);

    expect(container.firstElementChild).toHaveClass(
      'bg-skeleton',
      'animate-skeleton-pulse',
      'motion-reduce:animate-none',
      'h-5',
      'w-3/4',
    );
  });
});
