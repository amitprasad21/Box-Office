import { useId, useRef, useState, type ChangeEvent, type FormEvent, type RefObject } from 'react';
import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useToast } from '../../components/ui/Toast';
import { CATEGORIES, CATEGORY_LABELS } from '../../lib/categories';
import type { Event } from '../../lib/api';
import { formatCount, toDateTimeLocal } from '../../lib/format';
import { useFormErrors } from '../../lib/forms';
import {
  CODE_PATTERN,
  EVENT_FIELD_MESSAGES,
  IMAGE_URL_PATTERN,
  emptyEventValues,
  eventToValues,
  extraEventErrors,
  timeZoneLabel,
  toCreateBody,
  toUpdateBody,
  type EventFormValues,
} from './eventForm';
import { FormAlert } from './FormAlert';
import { TextArea } from './TextArea';
import { useSaveEvent } from './useEventMutations';

export type EventFormDialogProps = (
  { mode: 'create'; event?: undefined } | { mode: 'edit'; event: Event }
) & {
  open: boolean;
  onClose: () => void;
  /** Focus target when the opener is gone after close (RESPONSIVE §4.6). */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** Fixed clock for tests; defaults to the current time. */
  now?: Date;
};

const CREATE_FIELDS = [
  'code',
  'name',
  'venue',
  'category',
  'startsAt',
  'ticketPriceCents',
  'capacity',
  'imageUrl',
  'description',
] as const;
// The PUT schema has no capacity, so a capacity detail falls through to the form alert.
const EDIT_FIELDS = CREATE_FIELDS.filter((name) => name !== 'capacity');

const categoryOptions = [
  { value: '', label: 'Choose a category' },
  ...CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value] })),
];

/** Create an event, or edit an upcoming one's details (SCREEN-SPECIFICATIONS §7.1). */
export function EventFormDialog({
  mode,
  event: original,
  open,
  onClose,
  returnFocusRef,
  now,
}: EventFormDialogProps) {
  const [initial] = useState<EventFormValues>(() =>
    original ? eventToValues(original) : emptyEventValues(),
  );
  const [values, setValues] = useState<EventFormValues>(initial);
  const { errors, alert, validate, applyServerError, clearField } = useFormErrors();
  const save = useSaveEvent(original?.id);
  const toast = useToast();
  const codeRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const pending = save.isPending;
  const minStartsAt = toDateTimeLocal((now ?? new Date()).toISOString());
  // A future start is required on create, and on edit only once it changes (DEC-020).
  const checkStartsAt = !original || values.startsAt !== initial.startsAt;

  function close() {
    if (!pending) onClose();
  }

  function field<K extends keyof EventFormValues>(name: K, errorKey: string = name) {
    return {
      value: values[name],
      error: errors[errorKey],
      readOnly: pending,
      onChange: (
        event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
      ) => {
        const value = event.target.value;
        setValues((current) => ({ ...current, [name]: value }));
        clearField(errorKey);
      },
    };
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const extra = extraEventErrors(values, { now: now ?? new Date(), checkStartsAt });
    if (!validate(form, EVENT_FIELD_MESSAGES, extra)) return;
    const body = original ? toUpdateBody(values, original) : toCreateBody(values);
    save.mutate(body, {
      onSuccess: () => {
        toast.show(original ? 'Changes saved.' : 'Event created.');
        onClose();
      },
      onError: (error) =>
        applyServerError(form, error, original ? EDIT_FIELDS : CREATE_FIELDS, 'eventChange'),
    });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={mode === 'edit' ? 'Edit event' : 'New event'}
      size="lg"
      busy={pending}
      initialFocusRef={codeRef}
      returnFocusRef={returnFocusRef}
      actions={
        <>
          <Button variant="secondary" onClick={close} aria-disabled={pending || undefined}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={pending} pendingLabel="Saving…">
            {mode === 'edit' ? 'Save changes' : 'Create event'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        <Input
          ref={codeRef}
          label="Code"
          name="code"
          hint="3–20 letters, digits or hyphens."
          required
          minLength={3}
          maxLength={20}
          pattern={CODE_PATTERN}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="font-mono uppercase"
          {...field('code')}
        />
        <Input label="Name" name="name" required maxLength={120} {...field('name')} />
        <Input label="Venue" name="venue" required maxLength={120} {...field('venue')} />
        <Select
          label="Category"
          name="category"
          required
          options={categoryOptions}
          {...field('category')}
          disabled={pending}
        />
        <Input
          label="Starts at"
          name="startsAt"
          type="datetime-local"
          required
          min={checkStartsAt ? minStartsAt : undefined}
          hint={`Your time zone: ${timeZoneLabel()}`}
          {...field('startsAt')}
        />
        <Input
          label="Ticket price (₹)"
          name="ticketPriceCents"
          type="number"
          inputMode="decimal"
          required
          min={0}
          max={100000}
          step={0.01}
          adornment="₹"
          {...field('ticketPrice', 'ticketPriceCents')}
        />
        {original ? (
          // Seat counts change only through Add seats (DEC-013).
          <p className="text-body-sm text-ink-muted">
            Capacity {formatCount(original.capacity)}. Use Add seats to increase it.
          </p>
        ) : (
          <Input
            label="Capacity"
            name="capacity"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={100000}
            step={1}
            {...field('capacity')}
          />
        )}
        <Input
          label="Image URL"
          name="imageUrl"
          type="url"
          maxLength={2048}
          pattern={IMAGE_URL_PATTERN}
          placeholder="https://"
          {...field('imageUrl')}
        />
        <TextArea
          label="Description"
          name="description"
          maxLength={2000}
          {...field('description')}
        />
        <FormAlert message={alert} />
      </form>
    </Dialog>
  );
}
