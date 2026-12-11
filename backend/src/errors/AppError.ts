export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'EVENT_CODE_TAKEN'
  | 'EMAIL_TAKEN'
  | 'INSUFFICIENT_SEATS'
  | 'EVENT_STARTED'
  | 'ALREADY_CANCELLED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  EVENT_CODE_TAKEN: 409,
  EMAIL_TAKEN: 409,
  INSUFFICIENT_SEATS: 409,
  EVENT_STARTED: 409,
  ALREADY_CANCELLED: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export interface ErrorDetail {
  field: string;
  message: string;
}

/** An expected failure; errorHandler turns it into the envelope (DEC-023). */
export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
    this.status = STATUS[code];
  }
}

// Factories so services read as intent: `throw notFound('Event not found.')`.

export const validationError = (message: string, details?: ErrorDetail[]): AppError =>
  new AppError('VALIDATION_ERROR', message, details);

export const unauthenticated = (message = 'Authentication required.'): AppError =>
  new AppError('UNAUTHENTICATED', message);

export const forbidden = (
  message = 'You do not have permission to perform this action.',
): AppError => new AppError('FORBIDDEN', message);

export const notFound = (message: string): AppError => new AppError('NOT_FOUND', message);

export const conflict = (
  code:
    | 'EVENT_CODE_TAKEN'
    | 'EMAIL_TAKEN'
    | 'INSUFFICIENT_SEATS'
    | 'EVENT_STARTED'
    | 'ALREADY_CANCELLED',
  message: string,
): AppError => new AppError(code, message);
