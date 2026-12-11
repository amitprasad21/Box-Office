import { useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { ApiError, type Event } from '../../lib/api';
import { formatCount } from '../../lib/format';
import { useFormErrors, type FieldMessages } from '../../lib/forms';
import { FormAlert } from './FormAlert';
import { useAddSeats } from './useEventMutations';

/** Total capacity may never exceed this (DEC-055). */
export const MAX_CAPACITY = 100_000;

export interface AddSeatsDialogProps {
  event: Event;
  open: boolean;
  onClose: () => void;
  /** Focus target when the opener is gone after close (RESPONSIVE §4.6). */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

const WHOLE_NUMBER = 'Enter a whole number of seats, 1 or more.';
const ceilingMessage = (max: number) =>
  `Capacity can't exceed 100,000. You can add up to ${formatCount(max)} seats.`;

/** Increase capacity and seats by the same amount (SCREEN-SPECIFICATIONS §7.2, BR-12). */
export function AddSeatsDialog({ event, open, onClose, returnFocusRef }: AddSeatsDialogProps) {
  const [seats, setSeats] = useState('');
  const { errors, alert, validate, applyServerError, clearField } = useFormErrors();
  const addSeats = useAddSeats(event.id);
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const pending = addSeats.isPending;
  const max = Math.max(0, MAX_CAPACITY - event.capacity);
  const messages: FieldMessages = {
    seats: { rangeOverflow: ceilingMessage(max), invalid: WHOLE_NUMBER },
  };

  const n = Number(seats);
  const previewable = seats !== '' && Number.isInteger(n) && n >= 1 && n <= max;

  function close() {
    if (!pending) onClose();
  }

  function onSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    if (pending) return;
    const form = submitEvent.currentTarget;
    if (!validate(form, messages)) return;
    addSeats.mutate(n, {
      onSuccess: () => {
        toast.show(`Added ${formatCount(n)} ${n === 1 ? 'seat' : 'seats'} to ${event.name}.`);
        onClose();
      },
      onError: (error) => {
        // The ceiling 400 belongs under Seats even when the server sends no seats detail.
        const ceiling =
          error instanceof ApiError &&
          error.code === 'VALIDATION_ERROR' &&
          !error.details.some((detail) => detail.field === 'seats');
        const shown = ceiling
          ? new ApiError(400, 'VALIDATION_ERROR', error.message, [
              { field: 'seats', message: ceilingMessage(max) },
            ])
          : error;
        applyServerError(form, shown, ['seats'], 'eventChange');
      },
    });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Add seats"
      size="md"
      busy={pending}
      initialFocusRef={max > 0 ? inputRef : undefined}
      returnFocusRef={returnFocusRef}
      actions={
        <>
          <Button variant="secondary" onClick={close} aria-disabled={pending || undefined}>
            Cancel
          </Button>
          {max > 0 && (
            <Button type="submit" form={formId} pending={pending} pendingLabel="Adding…">
              Add seats
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <p className="text-body text-ink">{`${event.name} · ${event.code}`}</p>
        <p className="text-body-sm text-ink-muted">
          Currently {formatCount(event.seatsAvailable)} of {formatCount(event.capacity)} seats
          available
        </p>
      </div>
      {max > 0 ? (
        <form id={formId} noValidate onSubmit={onSubmit} className="mt-5 flex flex-col gap-3">
          <Input
            ref={inputRef}
            label="Seats to add"
            name="seats"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={max}
            step={1}
            value={seats}
            error={errors.seats}
            readOnly={pending}
            onChange={(changeEvent) => {
              setSeats(changeEvent.target.value);
              clearField('seats');
            }}
          />
          <p aria-live="polite" className="min-h-6 font-mono text-data text-ink">
            {previewable &&
              `New totals: ${formatCount(event.seatsAvailable + n)} of ${formatCount(event.capacity + n)}`}
          </p>
          <FormAlert message={alert} />
        </form>
      ) : (
        <p className="mt-5 text-body text-ink">{ceilingMessage(0)}</p>
      )}
    </Dialog>
  );
}
