import type { ReactNode } from 'react';
import { CalendarDays, Check, Clock, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import type { Category } from '../../lib/api';
import { CATEGORY_LABELS } from '../../lib/categories';

export type StatusBadgeVariant =
  'confirmed' | 'cancelled' | 'soldOut' | 'started' | 'upcoming' | 'eventRemoved';

export type BadgeProps =
  | { variant: 'category'; category: Category; children?: ReactNode }
  | { variant: StatusBadgeVariant; category?: never; children?: ReactNode };

const status: Record<StatusBadgeVariant, { label: string; className: string; Icon?: LucideIcon }> =
  {
    confirmed: { label: 'Confirmed', className: 'bg-success-bg text-success', Icon: Check },
    cancelled: { label: 'Cancelled', className: 'bg-cat-other-bg text-ink-muted', Icon: X },
    // The stamp is uppercased by CSS so screen readers read "Sold out", not letters.
    soldOut: {
      label: 'Sold out',
      className: 'bg-inverse text-on-inverse font-mono text-data-sm uppercase tracking-[0.06em]',
    },
    started: {
      label: 'Started',
      className: 'border border-line-strong text-ink-muted',
      Icon: Clock,
    },
    upcoming: {
      label: 'Upcoming',
      className: 'border border-line-strong text-ink-muted',
      Icon: CalendarDays,
    },
    eventRemoved: {
      label: 'Event removed',
      className: 'bg-warning-bg text-warning',
      Icon: TriangleAlert,
    },
  };

const categoryClass: Record<Category, string> = {
  CONCERT: 'bg-cat-concert-bg text-cat-concert',
  CONFERENCE: 'bg-cat-conference-bg text-cat-conference',
  SPORTS: 'bg-cat-sports-bg text-cat-sports',
  THEATRE: 'bg-cat-theatre-bg text-cat-theatre',
  COMEDY: 'bg-cat-comedy-bg text-cat-comedy',
  OTHER: 'bg-cat-other-bg text-cat-other',
};

const base =
  'inline-flex h-[22px] items-center gap-1 rounded-xs px-2 text-caption whitespace-nowrap';

/** Static text badge for category and status; colour is never the only cue (DESIGN-SYSTEM §13.9). */
export function Badge(props: BadgeProps) {
  if (props.variant === 'category') {
    return (
      <span className={`${base} ${categoryClass[props.category]}`}>
        {props.children ?? CATEGORY_LABELS[props.category]}
      </span>
    );
  }
  const { label, className, Icon } = status[props.variant];
  return (
    <span className={`${base} ${className}`}>
      {Icon && <Icon size={14} strokeWidth={1.75} aria-hidden="true" />}
      {props.children ?? label}
    </span>
  );
}
