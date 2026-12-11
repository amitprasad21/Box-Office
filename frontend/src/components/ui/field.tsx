import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';

/** Box shared by Input, Select and date inputs (DESIGN-SYSTEM §13.2-13.4). */
export function controlClass(invalid: boolean): string {
  return [
    't-input h-10 w-full rounded-sm border bg-surface px-3 text-body text-ink',
    'placeholder:text-ink-subtle hover:border-ink-muted',
    'transition-[border-color] duration-(--duration-quick) ease-out',
    'disabled:cursor-not-allowed disabled:bg-disabled disabled:text-ink-muted',
    // Error: border plus a 1 px inset shadow, 2 px visual weight without a size change.
    invalid ? 'border-danger shadow-[inset_0_0_0_1px_var(--color-danger)]' : 'border-line-strong',
  ].join(' ');
}

export const labelClass = 'text-label text-ink';

/** ids for aria-describedby: hint first, then error. */
export function describedBy(id: string, hint?: ReactNode, error?: ReactNode): string | undefined {
  const ids = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

export function FieldHint({ id, hint }: { id: string; hint?: string }) {
  if (!hint) return null;
  return (
    <p id={`${id}-hint`} className="text-body-sm text-ink-muted">
      {hint}
    </p>
  );
}

/** Inline field error (DESIGN-SYSTEM §13.15) with the M8 reveal. */
export function FieldError({ id, error }: { id: string; error?: ReactNode }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="t-error-msg flex items-start gap-1 text-body-sm text-danger">
      <CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{error}</span>
    </p>
  );
}
