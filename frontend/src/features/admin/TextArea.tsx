import { useId, type TextareaHTMLAttributes } from 'react';
import { FieldError, controlClass, labelClass } from '../../components/ui/field';

export interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'name'> {
  label: string;
  name: string;
  value: string;
  maxLength: number;
  error?: string;
}

/** Description field with the Input wiring and a live "{n}/{max}" counter (§7.1). */
export function TextArea({
  label,
  name,
  value,
  maxLength,
  error,
  className,
  ...rest
}: TextAreaProps) {
  const id = useId();
  const counterId = `${id}-count`;
  const invalid = Boolean(error);
  const box = controlClass(invalid).replace('h-10', 'min-h-28 py-2');
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        value={value}
        maxLength={maxLength}
        aria-invalid={invalid || undefined}
        aria-describedby={[counterId, error ? `${id}-error` : ''].filter(Boolean).join(' ')}
        className={[box, 'resize-y', className].filter(Boolean).join(' ')}
        {...rest}
      />
      <p id={counterId} className="self-end font-mono text-data-sm text-ink-muted">
        {value.length}/{maxLength}
      </p>
      <FieldError id={id} error={error} />
    </div>
  );
}
