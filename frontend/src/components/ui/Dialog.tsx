import { useEffect, useId, useRef, type ReactNode, type Ref, type RefObject } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

export type DialogSize = 'sm' | 'md' | 'lg';

export interface DialogProps {
  open: boolean;
  /** Called for Escape and the Close button (never while busy) and never for backdrop clicks. */
  onClose: () => void;
  title: ReactNode;
  /** When given, the title h2 gets tabIndex -1 so focus can move to it (e.g. a success state). */
  titleRef?: Ref<HTMLHeadingElement>;
  size?: DialogSize;
  /** Request in flight: Escape and Close are blocked so the outcome is never hidden. */
  busy?: boolean;
  /** Receives focus on open: the first field, or the least destructive button. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Focused after close when the opener is gone or disabled (RESPONSIVE §4.6). */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** id of the paragraph that describes a confirm dialog. */
  describedById?: string;
  children: ReactNode;
  actions?: ReactNode;
}

const widths: Record<DialogSize, string> = {
  sm: 'max-w-dialog-sm',
  md: 'max-w-dialog-md',
  lg: 'max-w-dialog-lg',
};

/** Reads a duration token in ms; tokens are 0ms under reduced motion. */
function durationMs(name: string, fallback: number): number {
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

function canFocus(el: HTMLElement | null | undefined): el is HTMLElement {
  return Boolean(el && el.isConnected && !(el as HTMLButtonElement).disabled);
}

/** Native <dialog> with showModal() (DEC-039), M1/M2 motion and explicit focus return (DEC-063). */
export function Dialog({
  open,
  onClose,
  title,
  titleRef,
  size = 'md',
  busy = false,
  initialFocusRef,
  returnFocusRef,
  describedById,
  children,
  actions,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  // Latest props for the event listeners and timers below.
  const latest = useRef({ busy, onClose, returnFocusRef });
  useEffect(() => {
    latest.current = { busy, onClose, returnFocusRef };
  });

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    function restoreFocus() {
      const opener = openerRef.current;
      openerRef.current = null;
      if (canFocus(opener)) opener.focus();
      if (document.activeElement !== opener) latest.current.returnFocusRef?.current?.focus();
    }

    if (open) {
      if (el.open && !el.classList.contains('is-closing')) return;
      if (!el.open) {
        openerRef.current = document.activeElement as HTMLElement | null;
        el.showModal();
      }
      el.classList.remove('is-closing');
      void el.offsetWidth; // reflow so the transition starts from the pre-open scale
      el.classList.add('is-open');
      initialFocusRef?.current?.focus();
      return;
    }

    if (!el.open) return;
    el.classList.remove('is-open');
    el.classList.add('is-closing');
    const timer = window.setTimeout(
      () => {
        el.classList.remove('is-closing');
        el.close();
        restoreFocus();
      },
      durationMs('--modal-close-dur', 150),
    );
    return () => window.clearTimeout(timer);
  }, [open, initialFocusRef]);

  // Escape fires `cancel`, which would close instantly and bypass `busy`: intercept it.
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    function onCancel(event: Event) {
      event.preventDefault();
      if (!latest.current.busy) latest.current.onClose();
    }
    el.addEventListener('cancel', onCancel);
    return () => el.removeEventListener('cancel', onCancel);
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={describedById}
      className={[
        't-modal m-auto w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] flex-col rounded-lg bg-surface p-0 text-ink shadow-overlay open:flex',
        widths[size],
      ].join(' ')}
    >
      <header className="flex items-start justify-between gap-4 p-6">
        <h2
          ref={titleRef}
          tabIndex={titleRef ? -1 : undefined}
          id={titleId}
          className={
            size === 'sm'
              ? 'font-display text-title-sm text-ink'
              : 'font-display text-display-md text-ink'
          }
        >
          {title}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close"
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!busy) onClose();
          }}
          icon={<X size={20} strokeWidth={1.75} aria-hidden="true" />}
          className="-mt-2 -mr-3"
        />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
      {actions && (
        <footer className="flex flex-col gap-3 border-t border-line px-6 py-4 sm:flex-row sm:justify-end [&>*]:w-full sm:[&>*]:w-auto">
          {actions}
        </footer>
      )}
    </dialog>
  );
}
