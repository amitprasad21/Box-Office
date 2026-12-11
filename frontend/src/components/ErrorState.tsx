import { useEffect, useRef } from 'react';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { Button } from './ui/Button';
import { errorMessage } from '../lib/errorMessages';
import { shake } from '../lib/shake';

export interface ErrorStateProps {
  /** "We couldn't load events." / "We couldn't load your bookings." */
  title: string;
  error: unknown;
  onRetry: () => void;
  /** A retry is in flight: Try again shows its loading state. */
  retrying?: boolean;
}

/** Section-level error replacing a list or table whose query failed (DESIGN-SYSTEM §13.14). */
export function ErrorState({ title, error, onRetry, retrying = false }: ErrorStateProps) {
  const ref = useRef<HTMLDivElement>(null);
  const firstError = useRef(error);

  // A repeated failure shakes the block once so the user sees the retry happened (M7).
  useEffect(() => {
    if (error !== firstError.current && ref.current) shake(ref.current);
  }, [error]);

  return (
    <div
      ref={ref}
      role="alert"
      className="t-shake mx-auto flex max-w-[28rem] flex-col items-center gap-3 py-12 text-center"
    >
      <CircleAlert size={20} strokeWidth={1.75} aria-hidden="true" className="text-danger" />
      <h2 className="font-display text-title-sm text-ink">{title}</h2>
      <p className="max-w-[65ch] text-body text-ink-muted">{errorMessage(error)}</p>
      <Button
        variant="secondary"
        onClick={onRetry}
        pending={retrying}
        icon={<RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />}
        className="mt-3"
      >
        Try again
      </Button>
    </div>
  );
}
