import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog } from './Dialog';
import { Button } from './Button';

function Harness({
  busy = false,
  withFallback = false,
  disableTriggerOnClose = false,
}: {
  busy?: boolean;
  withFallback?: boolean;
  disableTriggerOnClose?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [triggerDisabled, setTriggerDisabled] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  const fallbackRef = useRef<HTMLHeadingElement>(null);
  const close = () => {
    setOpen(false);
    if (disableTriggerOnClose) setTriggerDisabled(true);
  };
  return (
    <>
      <h2 ref={fallbackRef} tabIndex={-1}>
        Arijit Live card
      </h2>
      <Button disabled={triggerDisabled} onClick={() => setOpen(true)}>
        Cancel booking
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Cancel this booking?"
        size="sm"
        busy={busy}
        initialFocusRef={keepRef}
        returnFocusRef={withFallback ? fallbackRef : undefined}
        actions={
          <>
            <Button ref={keepRef} variant="secondary" onClick={close}>
              Keep booking
            </Button>
            <Button variant="danger">Cancel booking</Button>
          </>
        }
      >
        <p>Your 2 tickets will be released.</p>
      </Dialog>
    </>
  );
}

async function openHarness(props: Parameters<typeof Harness>[0] = {}) {
  render(<Harness {...props} />);
  const trigger = screen.getByRole('button', { name: 'Cancel booking' });
  trigger.focus();
  await userEvent.click(trigger);
  return { trigger, dialog: screen.getByRole('dialog', { name: 'Cancel this booking?' }) };
}

describe('Dialog (DESIGN-SYSTEM §13.7, RESPONSIVE §4.6)', () => {
  it('opens with showModal() and is found by role and name', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');

    const { dialog } = await openHarness();

    expect(showModal).toHaveBeenCalledTimes(1);
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAccessibleName('Cancel this booking?');
  });

  it('is not rendered as an open dialog while closed', () => {
    render(<Harness />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('moves initial focus to initialFocusRef', async () => {
    await openHarness();

    expect(screen.getByRole('button', { name: 'Keep booking' })).toHaveFocus();
  });

  it('returns focus to the opener after it closes', async () => {
    const { trigger, dialog } = await openHarness();

    await userEvent.click(screen.getByRole('button', { name: 'Keep booking' }));

    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
    expect(trigger).toHaveFocus();
  });

  it('falls back to returnFocusRef when the opener can no longer take focus', async () => {
    const { dialog } = await openHarness({ withFallback: true, disableTriggerOnClose: true });

    await userEvent.click(screen.getByRole('button', { name: 'Keep booking' }));

    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
    expect(screen.getByRole('heading', { name: 'Arijit Live card' })).toHaveFocus();
  });

  it('closes on Escape (the cancel event)', async () => {
    const { dialog } = await openHarness();

    const cancel = new Event('cancel', { cancelable: true });
    fireEvent(dialog, cancel);

    expect(cancel.defaultPrevented).toBe(true); // our close path runs instead of the instant one
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
  });

  it('closes from the Close button', async () => {
    const { dialog } = await openHarness();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
  });

  it('does not close on Escape or Close while busy; Close is aria-disabled', async () => {
    const { dialog } = await openHarness({ busy: true });

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    const close = screen.getByRole('button', { name: 'Close' });
    await userEvent.click(close);

    expect(close).toHaveAttribute('aria-disabled', 'true');
    expect(dialog).toHaveAttribute('open');
  });

  it('does not close on a backdrop click', async () => {
    const { dialog } = await openHarness();

    await userEvent.click(dialog);

    expect(dialog).toHaveAttribute('open');
  });
});
