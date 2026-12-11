import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError, type ApiErrorCode } from './api';
import { errorMessage } from './errorMessages';

const apiError = (code: string, status = 409) =>
  new ApiError(status, code as ApiErrorCode, 'server text');

describe('errorMessage (TC-UNIT-UI-10, DEC-063)', () => {
  it('maps NetworkError, INTERNAL_ERROR and FORBIDDEN to the global copy (SCREEN-SPECS §3.2)', () => {
    expect(errorMessage(new NetworkError())).toBe(
      "Can't reach the server. Check your connection and try again.",
    );
    expect(errorMessage(apiError('INTERNAL_ERROR', 500))).toBe(
      'Something went wrong on our side. Try again in a moment.',
    );
    expect(errorMessage(apiError('FORBIDDEN', 403))).toBe(
      "You don't have permission to do that. If your role changed, log out and in again.",
    );
  });

  it('uses the canonical copy from §3.3, never the server message, for mapped codes', () => {
    expect(errorMessage(apiError('INSUFFICIENT_SEATS'), 'booking')).toBe(
      'Not enough seats left for that many tickets. Seat counts have been updated; choose fewer tickets.',
    );
    expect(errorMessage(apiError('ALREADY_CANCELLED'))).toBe('This booking was already cancelled.');
    expect(errorMessage(apiError('EVENT_CODE_TAKEN'))).toBe(
      'This event code is already in use. Choose another.',
    );
    expect(errorMessage(apiError('EMAIL_TAKEN'))).toBe(
      'An account with this email already exists. Log in instead.',
    );
    expect(errorMessage(apiError('RATE_LIMITED', 429))).toBe(
      'Too many attempts. Wait a minute, then try again.',
    );
    expect(errorMessage(apiError('VALIDATION_ERROR', 400))).toBe('Some fields need attention.');
  });

  it('uses context-specific copy where the screens differ', () => {
    expect(errorMessage(apiError('EVENT_STARTED'), 'booking')).toBe(
      "This event has already started and can't be booked.",
    );
    expect(errorMessage(apiError('EVENT_STARTED'), 'cancel')).toBe(
      'This event has started, so the booking can no longer be cancelled.',
    );
    expect(errorMessage(apiError('EVENT_STARTED'), 'eventChange')).toBe(
      'This event has started and can no longer be changed.',
    );
    expect(errorMessage(apiError('NOT_FOUND', 404), 'booking')).toBe(
      'This event is no longer available.',
    );
    expect(errorMessage(apiError('NOT_FOUND', 404), 'cancel')).toBe(
      'This booking no longer exists.',
    );
    expect(errorMessage(apiError('NOT_FOUND', 404), 'eventChange')).toBe(
      'This event no longer exists. It may have been deleted.',
    );
    expect(errorMessage(apiError('NOT_FOUND', 404), 'eventDelete')).toBe(
      'This event was already deleted.',
    );
    expect(errorMessage(apiError('FORBIDDEN', 403), 'cancel')).toBe(
      'You can only cancel your own bookings.',
    );
    expect(errorMessage(apiError('UNAUTHENTICATED', 401), 'login')).toBe(
      'Invalid email or password.',
    );
  });

  it('falls back to the server message for an unmapped code or context', () => {
    expect(errorMessage(apiError('I_AM_A_TEAPOT', 418))).toBe('server text');
    expect(errorMessage(apiError('EVENT_STARTED'))).toBe('server text');
  });

  it('uses the generic copy for anything that is not an API or network error', () => {
    expect(errorMessage(new Error('stack trace text'))).toBe(
      'Something went wrong on our side. Try again in a moment.',
    );
  });
});
