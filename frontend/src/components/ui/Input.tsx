import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { FieldError, FieldHint, controlClass, describedBy, labelClass } from './field';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'name'> {
  label: string;
  name: string;
  hint?: string;
  /** Usually a string; may hold an inline link (e.g. "Log in instead"). */
  error?: ReactNode;
  /** Leading adornment such as "₹" or a Search icon; decorative, hidden from assistive tech. */
  adornment?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}

/** Label + input + hint + error wiring (DESIGN-SYSTEM §13.2). */
export function Input({
  label,
  name,
  hint,
  error,
  adornment,
  id,
  className,
  ref,
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const invalid = Boolean(error);

  const control = (
    <input
      ref={ref}
      id={inputId}
      name={name}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy(inputId, hint, error)}
      className={[controlClass(invalid), adornment ? 'pl-8' : '', className]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    />
  );

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className={labelClass}>
        {label}
      </label>
      {adornment ? (
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-body text-ink-muted"
          >
            {adornment}
          </span>
          {control}
        </div>
      ) : (
        control
      )}
      <FieldHint id={inputId} hint={hint} />
      <FieldError id={inputId} error={error} />
    </div>
  );
}
