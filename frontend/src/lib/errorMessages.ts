import { ApiError, NetworkError, type ApiErrorCode } from './api';

/** Where the error happened, for codes whose copy differs per screen (SCREEN-SPECIFICATIONS). */
export type ErrorContext = 'login' | 'booking' | 'cancel' | 'eventChange' | 'eventDelete';

export const NETWORK_MESSAGE = "Can't reach the server. Check your connection and try again.";
export const INTERNAL_MESSAGE = 'Something went wrong on our side. Try again in a moment.';

/** Canonical code → copy (SCREEN-SPECIFICATIONS §3.2, §3.3). */
const defaults: Partial<Record<ApiErrorCode, string>> = {
  VALIDATION_ERROR: 'Some fields need attention.',
  FORBIDDEN: "You don't have permission to do that. If your role changed, log out and in again.",
  EVENT_CODE_TAKEN: 'This event code is already in use. Choose another.',
  EMAIL_TAKEN: 'An account with this email already exists. Log in instead.',
  INSUFFICIENT_SEATS:
    'Not enough seats left for that many tickets. Seat counts have been updated; choose fewer tickets.',
  ALREADY_CANCELLED: 'This booking was already cancelled.',
  RATE_LIMITED: 'Too many attempts. Wait a minute, then try again.',
  INTERNAL_ERROR: INTERNAL_MESSAGE,
};

/** Per-screen overrides (§4, §5.4, §6.3, §7.1-7.3). */
const overrides: Record<ErrorContext, Partial<Record<ApiErrorCode, string>>> = {
  login: { UNAUTHENTICATED: 'Invalid email or password.' },
  booking: {
    EVENT_STARTED: "This event has already started and can't be booked.",
    NOT_FOUND: 'This event is no longer available.',
  },
  cancel: {
    EVENT_STARTED: 'This event has started, so the booking can no longer be cancelled.',
    NOT_FOUND: 'This booking no longer exists.',
    FORBIDDEN: 'You can only cancel your own bookings.',
  },
  eventChange: {
    EVENT_STARTED: 'This event has started and can no longer be changed.',
    NOT_FOUND: 'This event no longer exists. It may have been deleted.',
  },
  eventDelete: { NOT_FOUND: 'This event was already deleted.' },
};

/**
 * The UI's own copy for an error. Screens never render ApiError.message directly; the
 * server message is only the fallback for a code with no mapping (DEC-063).
 */
export function errorMessage(error: unknown, context?: ErrorContext): string {
  if (error instanceof NetworkError) return NETWORK_MESSAGE;
  if (!(error instanceof ApiError)) return INTERNAL_MESSAGE;
  return (context && overrides[context][error.code]) ?? defaults[error.code] ?? error.message;
}
