import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import type { Category } from '../../lib/api';
import { CATEGORIES, CATEGORY_LABELS } from '../../lib/categories';
import { localDayEndIso, localDayStartIso, rupeesToPaise } from '../../lib/format';
import { useFormErrors, type FieldMessages } from '../../lib/forms';
import type { EventFilters as Filters } from './useEvents';

/** Raw form values; inputs are named after the API query params so `details` map 1:1. */
export interface FilterValues {
  name: string;
  venue: string;
  category: Category | '';
  from: string;
  to: string;
  minPriceCents: string;
  maxPriceCents: string;
}

export const EMPTY_FILTER_VALUES: FilterValues = {
  name: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPriceCents: '',
  maxPriceCents: '',
};

const FIELDS = Object.keys(EMPTY_FILTER_VALUES);

/**
 * Form values → normalised filters (DEC-061): trimmed text, rupees → paise, local day
 * bounds → ISO UTC, empty values omitted. Keys are added in a fixed order.
 */
export function normaliseFilters(values: FilterValues): Filters {
  const filters: Filters = {};
  const name = values.name.trim();
  const venue = values.venue.trim();
  if (name) filters.name = name;
  if (venue) filters.venue = venue;
  if (values.category) filters.category = values.category;
  if (values.from) filters.from = localDayStartIso(values.from);
  if (values.to) filters.to = localDayEndIso(values.to);
  const min = values.minPriceCents.trim() ? rupeesToPaise(values.minPriceCents) : null;
  const max = values.maxPriceCents.trim() ? rupeesToPaise(values.maxPriceCents) : null;
  if (min !== null) filters.minPriceCents = min;
  if (max !== null) filters.maxPriceCents = max;
  return filters;
}

const PRICE_MESSAGES = {
  badInput: 'Enter an amount in rupees.',
  rangeUnderflow: 'Enter 0 or more.',
  rangeOverflow: 'Enter at most ₹1,00,000.',
  stepMismatch: 'Use at most 2 decimal places.',
};

const MESSAGES: FieldMessages = {
  from: { badInput: 'Enter a valid date.' },
  to: { badInput: 'Enter a valid date.' },
  minPriceCents: PRICE_MESSAGES,
  maxPriceCents: PRICE_MESSAGES,
};

/** From ≤ To and Min ≤ Max (SCREEN-SPECIFICATIONS §5.1). */
function crossFieldErrors(values: FilterValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (values.from && values.to && values.to < values.from) {
    errors.to = 'End date must be on or after the start date.';
  }
  const min = rupeesToPaise(values.minPriceCents);
  const max = rupeesToPaise(values.maxPriceCents);
  if (min !== null && max !== null && max < min) {
    errors.maxPriceCents = 'Maximum price must be at least the minimum.';
  }
  return errors;
}

const CATEGORY_OPTIONS = [
  { value: '', label: 'All' },
  ...CATEGORIES.map((category) => ({ value: category, label: CATEGORY_LABELS[category] })),
];

export interface EventFiltersProps {
  /** The applied filters (drive "Clear filters" and the "(n active)" count). */
  applied: Filters;
  onSubmit: (filters: Filters) => void;
  onClear: () => void;
  /** The search request's error; VALIDATION_ERROR details are shown under the fields. */
  serverError: unknown;
}

/** Filter bar (DESIGN-SYSTEM §13.17). Applies on Search only, never per keystroke. */
export function EventFilters({ applied, onSubmit, onClear, serverError }: EventFiltersProps) {
  const [values, setValues] = useState<FilterValues>(EMPTY_FILTER_VALUES);
  const [open, setOpen] = useState(false);
  const form = useFormErrors();
  const { applyServerError } = form;
  const formRef = useRef<HTMLFormElement>(null);
  const formId = useId();
  const activeCount = Object.keys(applied).length;

  // A rejected search (e.g. from > to that slipped past the client) maps details to fields.
  useEffect(() => {
    if (serverError && formRef.current) applyServerError(formRef.current, serverError, FIELDS);
  }, [serverError, applyServerError]);

  function onChange(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    form.clearField(name);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.validate(event.currentTarget, MESSAGES, crossFieldErrors(values))) return;
    onSubmit(normaliseFilters(values));
  }

  function clear() {
    setValues(EMPTY_FILTER_VALUES);
    form.reset();
    onClear();
  }

  const priceProps = {
    type: 'number',
    min: 0,
    max: 100000,
    step: 0.01,
    inputMode: 'decimal' as const,
    onChange,
  };

  return (
    <div className="mb-8">
      <Button
        variant="ghost"
        aria-expanded={open}
        aria-controls={formId}
        onClick={() => setOpen((current) => !current)}
        // `!` beats the base justify-center: label left, chevron right (DESIGN-SYSTEM §13.17).
        className={`w-full justify-between! sm:hidden ${open ? 'mb-3' : ''}`}
      >
        {activeCount > 0 ? `Filters (${activeCount} active)` : 'Filters'}
        <ChevronDown
          size={16}
          strokeWidth={1.75}
          aria-hidden="true"
          className={open ? 'rotate-180' : undefined}
        />
      </Button>
      <form
        ref={formRef}
        id={formId}
        role="search"
        aria-label="Filter events"
        noValidate
        onSubmit={submit}
        className={`${open ? 'flex' : 'hidden'} flex-col gap-4 rounded-md bg-sunken p-4 sm:flex`}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Name"
            name="name"
            maxLength={120}
            value={values.name}
            onChange={onChange}
            error={form.errors.name}
            adornment={<Search size={16} strokeWidth={1.75} />}
          />
          <Input
            label="Venue"
            name="venue"
            maxLength={120}
            value={values.venue}
            onChange={onChange}
            error={form.errors.venue}
          />
          <Select
            label="Category"
            name="category"
            options={CATEGORY_OPTIONS}
            value={values.category}
            onChange={onChange}
            error={form.errors.category}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="From"
            name="from"
            type="date"
            value={values.from}
            onChange={onChange}
            error={form.errors.from}
          />
          <Input
            label="To"
            name="to"
            type="date"
            min={values.from || undefined}
            value={values.to}
            onChange={onChange}
            error={form.errors.to}
          />
          <Input
            label="Min price (₹)"
            name="minPriceCents"
            value={values.minPriceCents}
            error={form.errors.minPriceCents}
            {...priceProps}
          />
          <Input
            label="Max price (₹)"
            name="maxPriceCents"
            value={values.maxPriceCents}
            error={form.errors.maxPriceCents}
            {...priceProps}
          />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end [&>*]:w-full sm:[&>*]:w-auto">
          {activeCount > 0 && (
            <Button variant="secondary" onClick={clear}>
              Clear filters
            </Button>
          )}
          <Button type="submit" icon={<Search size={16} strokeWidth={1.75} aria-hidden="true" />}>
            Search
          </Button>
        </div>
      </form>
    </div>
  );
}
