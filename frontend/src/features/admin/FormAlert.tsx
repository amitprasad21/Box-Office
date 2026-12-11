import { CircleAlert } from 'lucide-react';

/**
 * Form-level alert for dialogs (DESIGN-SYSTEM §13.16). The role="alert" container is always
 * rendered so a message inserted later is announced (RESPONSIVE §4.4).
 */
export function FormAlert({ message }: { message: string | null }) {
  const split = message ? message.indexOf('. ') : -1;
  const first = message && split >= 0 ? message.slice(0, split + 1) : message;
  const rest = message && split >= 0 ? message.slice(split + 1) : '';
  return (
    <div role="alert">
      {message && (
        <p className="mt-6 flex items-start gap-2 rounded-md bg-danger-bg p-3 text-body-sm text-ink">
          <CircleAlert
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-danger"
          />
          <span>
            <strong className="font-semibold">{first}</strong>
            {rest}
          </span>
        </p>
      )}
    </div>
  );
}
