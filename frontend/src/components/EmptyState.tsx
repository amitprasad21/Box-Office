import type { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  body: ReactNode;
  /** At most one action (DESIGN-SYSTEM §13.13). */
  action?: ReactNode;
}

/** Shared empty pattern for /events, /bookings and /admin/events. No illustrations. */
export function EmptyState({ title, body, action }: EmptyStateProps) {
  return (
    <div className="mx-auto flex max-w-[28rem] flex-col items-center gap-3 py-12 text-center">
      <h2 className="font-display text-title-sm text-ink">{title}</h2>
      <p className="max-w-[65ch] text-body text-ink-muted">{body}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
