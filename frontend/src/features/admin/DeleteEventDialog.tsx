import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { ApiError, type Event } from '../../lib/api';
import { errorMessage } from '../../lib/errorMessages';
import { adminEventStatus } from './eventStatus';
import { FormAlert } from './FormAlert';
import { useDeleteEvent } from './useEventMutations';

export interface DeleteEventDialogProps {
  event: Event;
  open: boolean;
  onClose: () => void;
  /** Focus target after a delete, when the row's Delete button is gone (RESPONSIVE §4.6). */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** Fixed clock for tests; defaults to the current time. */
  now?: Date;
}

/** Confirm a soft delete, safe option first (SCREEN-SPECIFICATIONS §7.3, DEC-039, DEC-057). */
export function DeleteEventDialog({
  event,
  open,
  onClose,
  returnFocusRef,
  now,
}: DeleteEventDialogProps) {
  const remove = useDeleteEvent(event.id);
  const toast = useToast();
  const keepRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const [alert, setAlert] = useState<string | null>(null);
  const [alreadyDeleted, setAlreadyDeleted] = useState(false);
  const pending = remove.isPending;
  // Deleting a started event keeps its bookings as history (DEC-057).
  const started = adminEventStatus(event, now) === 'started';

  // The Delete button disappears after a 404, so focus moves to the Close that replaces it.
  useEffect(() => {
    if (alreadyDeleted) closeRef.current?.focus();
  }, [alreadyDeleted]);

  function close() {
    if (!pending) onClose();
  }

  function confirm() {
    setAlert(null);
    remove.mutate(undefined, {
      onSuccess: () => {
        toast.show(
          started
            ? 'Event deleted. Its bookings are kept as history.'
            : 'Event deleted. Its confirmed bookings were cancelled.',
        );
        onClose();
      },
      onError: (error) => {
        setAlert(errorMessage(error, 'eventDelete'));
        if (error instanceof ApiError && error.code === 'NOT_FOUND') setAlreadyDeleted(true);
      },
    });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={`Delete "${event.name}"?`}
      size="sm"
      busy={pending}
      initialFocusRef={keepRef}
      returnFocusRef={returnFocusRef}
      describedById={descriptionId}
      actions={
        alreadyDeleted ? (
          <Button ref={closeRef} variant="secondary" onClick={close}>
            Close
          </Button>
        ) : (
          <>
            <Button
              ref={keepRef}
              variant="secondary"
              onClick={close}
              aria-disabled={pending || undefined}
            >
              Keep event
            </Button>
            <Button variant="danger" onClick={confirm} pending={pending} pendingLabel="Deleting…">
              Delete event
            </Button>
          </>
        )
      }
    >
      <p id={descriptionId} className="text-body text-ink">
        The event will be removed from the event list and search.{' '}
        {started
          ? 'Its bookings are kept as history.'
          : 'All confirmed bookings for it will be cancelled; their seats are not restored.'}{' '}
        This can't be undone from the app.
      </p>
      <FormAlert message={alert} />
    </Dialog>
  );
}
