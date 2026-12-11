import { useId, useRef, useState, type RefObject } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { useToast } from '../../components/ui/Toast';
import { ApiError, type ApiErrorCode, type Booking } from '../../lib/api';
import { INTERNAL_MESSAGE, errorMessage } from '../../lib/errorMessages';
import { formatCount, formatDateTime } from '../../lib/format';
import { useCancelBooking } from './useCancelBooking';

export interface CancelBookingDialogProps {
  booking: Booking;
  open: boolean;
  onClose: () => void;
  /** The card heading: focus target once the Cancel button is gone (§4.6). */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

/** Codes after which retrying cannot succeed: the confirm button becomes Close (§6.3). */
const FINAL: ReadonlySet<ApiErrorCode> = new Set([
  'ALREADY_CANCELLED',
  'EVENT_STARTED',
  'FORBIDDEN',
  'NOT_FOUND',
]);

function cancelErrorCopy(error: unknown): string {
  // A malformed id is a client bug, not something the user can fix.
  if (error instanceof ApiError && error.code === 'VALIDATION_ERROR') return INTERNAL_MESSAGE;
  return errorMessage(error, 'cancel');
}

const ticketsCopy = (n: number) => `${formatCount(n)} ${n === 1 ? 'ticket' : 'tickets'}`;

/** Destructive confirmation with the safe option first (SCREEN-SPECIFICATIONS §6.3, P5). */
export function CancelBookingDialog({
  booking,
  open,
  onClose,
  returnFocusRef,
}: CancelBookingDialogProps) {
  const [failure, setFailure] = useState<{ message: string; final: boolean } | null>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const { show } = useToast();
  const mutation = useCancelBooking();
  const pending = mutation.isPending;

  function close() {
    if (!pending) onClose();
  }

  function confirm() {
    if (pending) return;
    setFailure(null);
    mutation.mutate(booking.id, {
      onSuccess: (result) => {
        show(`Booking cancelled. ${ticketsCopy(result.tickets)} released.`);
        onClose();
      },
      onError: (error) => {
        const final = error instanceof ApiError && FINAL.has(error.code);
        setFailure({ message: cancelErrorCopy(error), final });
      },
    });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Cancel this booking?"
      size="sm"
      busy={pending}
      initialFocusRef={keepRef}
      returnFocusRef={returnFocusRef}
      describedById={descriptionId}
      actions={
        failure?.final ? (
          <Button variant="secondary" onClick={close}>
            Close
          </Button>
        ) : (
          <>
            <Button
              ref={keepRef}
              variant="secondary"
              aria-disabled={pending || undefined}
              onClick={close}
            >
              Keep booking
            </Button>
            <Button variant="danger" pending={pending} pendingLabel="Cancelling…" onClick={confirm}>
              Cancel booking
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <div>
          <p className="text-body font-semibold text-ink">
            {ticketsCopy(booking.tickets)} for {booking.event.name}
          </p>
          <p className="text-body-sm text-ink-muted tabular">
            {formatDateTime(booking.event.startsAt)}
          </p>
        </div>
        <p id={descriptionId} className="text-body text-ink">
          Your seats will be released to other people. This can't be undone.
        </p>
        <Alert>{failure?.message}</Alert>
      </div>
    </Dialog>
  );
}
