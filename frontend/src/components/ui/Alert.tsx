import type { ReactNode, Ref } from 'react';
import { CircleAlert, Info } from 'lucide-react';

export type AlertVariant = 'danger' | 'info';

export interface AlertProps {
  variant?: AlertVariant;
  /** The message; when empty, only the (invisible) live region is rendered. */
  children?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}

const styles: Record<AlertVariant, { box: string; icon: string; Icon: typeof Info }> = {
  danger: { box: 'bg-danger-bg text-ink', icon: 'text-danger', Icon: CircleAlert },
  info: { box: 'bg-info-bg text-ink', icon: 'text-info', Icon: Info },
};

/**
 * Form-level or dialog alert (DESIGN-SYSTEM §13.16). The live region (`role="alert"` for
 * danger, `role="status"` for info) is always in the DOM, so a message inserted later is
 * announced (RESPONSIVE-AND-ACCESSIBILITY §4.4).
 */
export function Alert({ variant = 'danger', children, className, ref }: AlertProps) {
  const { box, icon, Icon } = styles[variant];
  const hasMessage = children !== undefined && children !== null && children !== false;
  return (
    <div
      ref={ref}
      role={variant === 'danger' ? 'alert' : 'status'}
      className={['t-shake', className].filter(Boolean).join(' ')}
    >
      {hasMessage && (
        <div className={`flex items-start gap-2 rounded-md p-3 text-body-sm ${box}`}>
          <Icon
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className={`mt-0.5 shrink-0 ${icon}`}
          />
          <div>{children}</div>
        </div>
      )}
    </div>
  );
}
