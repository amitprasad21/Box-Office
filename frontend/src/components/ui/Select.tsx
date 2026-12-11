import { useId, type Ref, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { FieldError, FieldHint, controlClass, describedBy, labelClass } from './field';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'name'> {
  label: string;
  name: string;
  options: SelectOption[];
  hint?: string;
  error?: string;
  ref?: Ref<HTMLSelectElement>;
}

/** Native <select> with the Input box and wiring (DESIGN-SYSTEM §13.3). */
export function Select({
  label,
  name,
  options,
  hint,
  error,
  id,
  className,
  ref,
  ...rest
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const invalid = Boolean(error);

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={selectId} className={labelClass}>
        {label}
      </label>
      <div className="group relative">
        <select
          ref={ref}
          id={selectId}
          name={name}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy(selectId, hint, error)}
          className={[controlClass(invalid), 'appearance-none pr-9', className]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={16}
          strokeWidth={1.75}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted group-hover:text-ink"
        />
      </div>
      <FieldHint id={selectId} hint={hint} />
      <FieldError id={selectId} error={error} />
    </div>
  );
}
