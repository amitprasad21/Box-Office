import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ToastProvider, useToast } from './Toast';

function Harness() {
  const { show } = useToast();
  return (
    <>
      <button type="button" onClick={() => show('Event created.')}>
        create
      </button>
      {[1, 2, 3, 4].map((n) => (
        <button key={n} type="button" onClick={() => show(`Toast ${n}`)}>
          toast {n}
        </button>
      ))}
    </>
  );
}

const region = () => screen.getByRole('status');

describe('Toast (DESIGN-SYSTEM §13.11)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('mounts an empty polite status region at start', () => {
    render(
      <ToastProvider>
        <Harness />
      </ToastProvider>,
    );

    expect(region()).toHaveAttribute('aria-live', 'polite');
    expect(region()).toBeEmptyDOMElement();
  });

  it('show() renders the message inside the status region', () => {
    render(
      <ToastProvider>
        <Harness />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'create' }));

    expect(within(region()).getByText('Event created.')).toBeInTheDocument();
  });

  it('auto-dismisses after 5 s and the close transition', () => {
    render(
      <ToastProvider>
        <Harness />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'create' }));

    act(() => vi.advanceTimersByTime(4_900));
    expect(screen.getByText('Event created.')).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(100 + 250));
    expect(screen.queryByText('Event created.')).not.toBeInTheDocument();
  });

  it('keeps at most 3, removing the oldest when a fourth arrives', () => {
    render(
      <ToastProvider>
        <Harness />
      </ToastProvider>,
    );

    for (const n of [1, 2, 3, 4]) {
      fireEvent.click(screen.getByRole('button', { name: `toast ${n}` }));
    }
    act(() => vi.advanceTimersByTime(250));

    expect(screen.queryByText('Toast 1')).not.toBeInTheDocument();
    expect(within(region()).getAllByText(/^Toast [234]$/)).toHaveLength(3);
  });

  it('pauses auto-dismiss while the pointer is over the region', () => {
    render(
      <ToastProvider>
        <Harness />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'create' }));

    fireEvent.mouseEnter(region());
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByText('Event created.')).toBeInTheDocument();

    fireEvent.mouseLeave(region());
    act(() => vi.advanceTimersByTime(5_000 + 250));
    expect(screen.queryByText('Event created.')).not.toBeInTheDocument();
  });

  it('has no buttons or links inside a toast', () => {
    render(
      <ToastProvider>
        <Harness />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'create' }));

    expect(within(region()).queryByRole('button')).not.toBeInTheDocument();
    expect(within(region()).queryByRole('link')).not.toBeInTheDocument();
  });
});
