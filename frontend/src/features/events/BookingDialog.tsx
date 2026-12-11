import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useNavigate } from 'react-router';
import { Check, Minus, Plus } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { FieldError, controlClass } from '../../components/ui/field';
import { ApiError, fieldErrors, type ApiErrorCode, type Booking, type Event } from '../../lib/api';
import { errorMessage } from '../../lib/errorMessages';
import { formatCount, formatDateTime, formatPrice } from '../../lib/format';
import { useBookEvent } from './useBookEvent';

export interface BookingDialogProps {
  /** The event as currently cached, so a refetch after a 409 updates seats and `max`. */
  event: Event;
  open: boolean;
  onClose: () => void;
  /** Fallback focus target when the Book button can no longer take focus (§4.6). */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

const WHOLE_NUMBER = 'Enter a whole number of tickets, 1 or more.';

function seatsLeftCopy(seats: number): string {
  return seats === 1 ? 'Only 1 seat is left.' : `Only ${formatCount(seats)} seats are left.`;
}

/** "3" → 3; anything that is not a whole number ≥ 1 → null. */
function parseTickets(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const n = Number(value);
  return n >= 1 ? n : null;
}

/**
 * What a failed booking does to the dialog (SCREEN-SPECIFICATIONS §5.4). The copy comes from
 * errorMessage(err, 'booking'); codes not listed (network, 500) leave Confirm to retry.
 */
type FollowUp = 'recheckSeats' | 'hideConfirm' | 'retry';

const FOLLOW_UP: Partial<Record<ApiErrorCode, FollowUp>> = {
  INSUFFICIENT_SEATS: 'recheckSeats',
  EVENT_STARTED: 'hideConfirm',
  NOT_FOUND: 'hideConfirm',
};

interface Failure {
  message: string;
  followUp: FollowUp;
}

function toFailure(error: unknown): Failure {
  const followUp = error instanceof ApiError ? FOLLOW_UP[error.code] : undefined;
  return { message: errorMessage(error, 'booking'), followUp: followUp ?? 'retry' };
}

/** Booking dialog: ticket stepper, live total, confirm and error mapping (SCREEN-SPECIFICATIONS §5.4). */
export function BookingDialog({ event, open, onClose, returnFocusRef }: BookingDialogProps) {
  const [value, setValue] = useState('1');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [booked, setBooked] = useState<Booking | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const navigate = useNavigate();
  const inputId = useId();
  const mutation = useBookEvent(event.id);
  const pending = mutation.isPending;

  const seats = event.seatsAvailable;
  const tickets = parseTickets(value);
  const terminal = failure?.followUp === 'hideConfirm';
  const rechecked = failure?.followUp === 'recheckSeats';
  const soldOut = rechecked && seats === 0;
  // After a 409 the refetched max may be below the typed value: say so, never clamp silently.
  const overMax =
    rechecked && tickets !== null && tickets > seats && seats > 0 ? seatsLeftCopy(seats) : null;
  const shownError = fieldError ?? overMax;

  function setTickets(next: string) {
    setValue(next);
    setFieldError(null);
  }

  function step(delta: number) {
    if (pending) return;
    const next = Math.min(Math.max((tickets ?? 1) + delta, 1), Math.max(seats, 1));
    setTickets(String(next));
  }

  function close() {
    if (!pending) onClose();
  }

  function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (pending || terminal || soldOut) return;
    const error = tickets === null ? WHOLE_NUMBER : tickets > seats ? seatsLeftCopy(seats) : null;
    if (error) {
      setFieldError(error);
      inputRef.current?.focus();
      return;
    }
    setFailure(null);
    mutation.mutate(tickets as number, {
      onSuccess: setBooked,
      onError: (err) => {
        const detail = fieldErrors(err).tickets;
        if (detail) {
          setFieldError(detail);
          return;
        }
        setFailure(toFailure(err));
      },
    });
  }

  // The success heading takes focus so screen readers announce it (§4.6).
  useEffect(() => {
    if (booked) titleRef.current?.focus();
  }, [booked]);

  if (booked) {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title="You're booked"
        titleRef={titleRef}
        size="md"
        returnFocusRef={returnFocusRef}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                navigate('/bookings');
              }}
            >
              View my bookings
            </Button>
            <Button onClick={onClose}>Done</Button>
          </>
        }
      >
        <BookingSuccess booking={booked} />
      </Dialog>
    );
  }

  const formId = `${inputId}-form`;
  const lowSeats = seats <= 10;

  return (
    <Dialog
      open={open}
      onClose={close}
      title={event.name}
      size="md"
      busy={pending}
      initialFocusRef={inputRef}
      returnFocusRef={returnFocusRef}
      actions={
        <>
          <Button variant="secondary" aria-disabled={pending || undefined} onClick={close}>
            {terminal || soldOut ? 'Close' : 'Cancel'}
          </Button>
          {soldOut ? (
            <p className="self-center text-body-sm font-semibold text-ink">
              This event just sold out.
            </p>
          ) : (
            !terminal && (
              <Button type="submit" form={formId} pending={pending} pendingLabel="Booking…">
                Confirm booking
              </Button>
            )
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-sm text-ink-muted tabular">
          {formatDateTime(event.startsAt)} · {event.venue}
        </p>
        {event.description && (
          <p className="text-body text-ink line-clamp-4">{event.description}</p>
        )}
        <div aria-hidden="true" className="border-t border-dashed border-line" />
        <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor={inputId} className="text-label text-ink">
            Tickets
          </label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-2 rounded-sm bg-sunken p-0.5">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Decrease tickets"
                aria-disabled={pending || undefined}
                disabled={(tickets ?? 1) <= 1}
                onClick={() => step(-1)}
                icon={<Minus size={20} strokeWidth={1.75} aria-hidden="true" />}
              />
              <input
                ref={inputRef}
                id={inputId}
                name="tickets"
                type="number"
                inputMode="numeric"
                min={1}
                max={seats}
                step={1}
                value={value}
                readOnly={pending}
                onChange={(e) => setTickets(e.target.value)}
                aria-invalid={shownError ? true : undefined}
                aria-describedby={shownError ? `${inputId}-error` : undefined}
                className={`${controlClass(Boolean(shownError))} w-16 text-center font-mono text-data-lg`}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Increase tickets"
                aria-disabled={pending || undefined}
                disabled={tickets !== null && tickets >= seats}
                onClick={() => step(1)}
                icon={<Plus size={20} strokeWidth={1.75} aria-hidden="true" />}
              />
            </div>
            <p className={`text-body-sm ${lowSeats ? 'text-warning' : 'text-ink-muted'}`}>
              {formatCount(seats)} {seats === 1 ? 'seat' : 'seats'} left
            </p>
          </div>
          <FieldError id={inputId} error={shownError ?? undefined} />
          <p className="font-mono text-data-sm text-ink-muted">
            {formatPrice(event.ticketPriceCents)} × {tickets === null ? '–' : formatCount(tickets)}
          </p>
          <p aria-live="polite" className="flex items-baseline justify-between gap-4">
            <span className="text-label text-ink">Total</span>
            <span className="font-mono text-data-lg text-ink">
              {tickets === null ? '–' : formatPrice(event.ticketPriceCents * tickets)}
            </span>
          </p>
        </form>
        <Alert>{failure?.message}</Alert>
      </div>
    </Dialog>
  );
}

/** Success ticket stub; every value comes from the 201 response (BR-04, DEC-033). */
function BookingSuccess({ booking }: { booking: Booking }) {
  const { tickets, totalPriceCents, createdAt, event } = booking;
  // Flip the check from "out" to "in" one frame after mount so M9 runs.
  const [checkState, setCheckState] = useState<'out' | 'in'>('out');
  useEffect(() => {
    const frame = requestAnimationFrame(() => setCheckState('in'));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="t-success-panel ticket-wrap">
      <div className="ticket ticket--v flex flex-col bg-sunken [--stub-size:6.5rem]">
        <div className="flex flex-col items-start gap-2 p-4 pb-6">
          <span className="t-success-check" data-state={checkState}>
            <Check size={48} strokeWidth={2} aria-hidden="true" className="text-success" />
          </span>
          <p className="text-body font-semibold text-ink">
            {formatCount(tickets)} {tickets === 1 ? 'ticket' : 'tickets'} · {event.name}
          </p>
          <p className="text-body-sm text-ink-muted tabular">
            {formatDateTime(event.startsAt)} · {event.venue}
          </p>
        </div>
        <div aria-hidden="true" className="ticket__perforation" />
        <div className="flex h-(--stub-size) flex-col justify-center gap-1 px-4 py-3">
          <p className="flex items-baseline justify-between gap-4">
            <span className="text-label text-ink">Total</span>
            <span className="font-mono text-data-lg text-ink">{formatPrice(totalPriceCents)}</span>
          </p>
          <p className="flex items-baseline justify-between gap-4 text-body-sm text-ink-muted">
            <span className="tabular">Booked on {formatDateTime(createdAt)}</span>
            <span className="font-mono text-data-sm">{event.code}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
