import {
  useCallback,
  useLayoutEffect,
  useRef,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { LoaderCircle } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
/** `icon` is a square 44 px button for icon-only controls (give it an aria-label). */
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Request in flight: aria-busy + aria-disabled (still focusable), clicks ignored. */
  pending?: boolean;
  /** Progress wording shown while pending, e.g. "Booking…". */
  pendingLabel?: string;
  /** Leading icon (pass it with aria-hidden="true"); replaced by the spinner while pending. */
  icon?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

// Colour changes over --duration-quick, the press nudge over --duration-micro (M12, M13).
const base = [
  'relative inline-flex shrink-0 items-center justify-center gap-2 rounded-sm whitespace-nowrap select-none',
  '[transition:background-color_var(--duration-quick)_var(--ease-out),border-color_var(--duration-quick)_var(--ease-out),color_var(--duration-quick)_var(--ease-out),transform_var(--duration-micro)_var(--ease-out)]',
  // Touch target of at least 44 px for the 32 px and 40 px sizes (RESPONSIVE §2.7).
  "after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-['']",
  'disabled:cursor-not-allowed aria-disabled:cursor-not-allowed',
].join(' ');

const pressable = 'enabled:active:translate-y-px motion-reduce:enabled:active:translate-y-0';

const variants: Record<ButtonVariant, string> = {
  primary: `bg-accent text-on-accent enabled:hover:bg-accent-hover enabled:active:bg-accent-pressed ${pressable} disabled:bg-disabled disabled:text-ink-muted`,
  secondary: `border border-line-strong bg-surface text-ink enabled:hover:bg-sunken enabled:active:bg-skeleton ${pressable} disabled:border-transparent disabled:bg-disabled disabled:text-ink-muted`,
  ghost:
    'bg-transparent text-ink enabled:hover:bg-sunken enabled:active:bg-skeleton disabled:text-ink-subtle',
  danger: `bg-danger text-surface enabled:hover:bg-danger-hover enabled:active:bg-danger-pressed ${pressable} disabled:bg-disabled disabled:text-ink-muted`,
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-label',
  md: 'h-10 px-4 text-label',
  lg: 'h-12 px-5 text-body font-semibold',
  icon: 'size-11',
};

const iconSize: Record<ButtonSize, number> = { sm: 16, md: 16, lg: 20, icon: 20 };

/** One button vocabulary for every screen (DESIGN-SYSTEM §13.1). */
export function Button({
  variant = 'primary',
  size = 'md',
  pending = false,
  pendingLabel,
  icon,
  type = 'button',
  className,
  children,
  onClick,
  ref,
  ...rest
}: ButtonProps) {
  const innerRef = useRef<HTMLButtonElement | null>(null);
  const idleWidth = useRef(0);

  const setRefs = useCallback(
    (node: HTMLButtonElement | null) => {
      innerRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  // Lock the width to the idle width while pending, so the label swap causes no layout shift.
  useLayoutEffect(() => {
    const node = innerRef.current;
    if (!node) return;
    if (pending) {
      node.style.minWidth = idleWidth.current ? `${idleWidth.current}px` : '';
    } else {
      node.style.minWidth = '';
      idleWidth.current = node.offsetWidth;
    }
  }, [pending]);

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (pending) {
      event.preventDefault(); // also stops a submit button from submitting again
      return;
    }
    onClick?.(event);
  }

  const iconPx = iconSize[size];
  return (
    <button
      ref={setRefs}
      type={type}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      onClick={handleClick}
      className={[base, variants[variant], sizes[size], className].filter(Boolean).join(' ')}
      {...rest}
    >
      {pending ? (
        <LoaderCircle
          size={iconPx}
          strokeWidth={1.75}
          aria-hidden="true"
          className="animate-spin motion-reduce:animate-none"
        />
      ) : (
        icon
      )}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
