/**
 * The only module that calls `fetch` (FRONTEND-ARCHITECTURE §5). Response types mirror
 * API-SPECIFICATION §4; there is no shared package with the backend (DEC-011).
 */

export type Role = 'USER' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type Category = 'CONCERT' | 'CONFERENCE' | 'SPORTS' | 'THEATRE' | 'COMEDY' | 'OTHER';

export interface Event {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  description: string | null;
  imageUrl: string | null;
  /** ISO 8601 UTC. */
  startsAt: string;
  /** Integer paise. */
  ticketPriceCents: number;
  capacity: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface Booking {
  id: string;
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: number;
  status: BookingStatus;
  createdAt: string;
  cancelledAt: string | null;
  event: {
    id: string;
    code: string;
    name: string;
    venue: string;
    startsAt: string;
    isDeleted: boolean;
  };
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export type ApiErrorCode =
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

export interface FieldIssue {
  field: string;
  message: string;
}

/** A non-2xx response. Screens show their own copy by `code`, not `message` (DEC-063). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: FieldIssue[];

  constructor(status: number, code: ApiErrorCode, message: string, details: FieldIssue[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** `fetch` itself failed: offline, DNS, CORS, server unreachable. */
export class NetworkError extends Error {
  constructor(message = 'Network request failed.', options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'NetworkError';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

const TOKEN_KEY = 'auth.token';

let onUnauthenticated: (() => void) | null = null;

/** AuthProvider registers `() => logout('expired')` here on mount (FRONTEND-ARCHITECTURE §4). */
export function setOnUnauthenticated(handler: (() => void) | null): void {
  onUnauthenticated = handler;
}

function baseUrl(): string {
  return `${import.meta.env.VITE_API_URL ?? ''}/api`;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new NetworkError(undefined, { cause: error });
  }

  if (response.ok) {
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  // A 401 on login/register is a form error; anywhere else the session has ended (DEC-060).
  if (response.status === 401 && !path.startsWith('/auth/')) onUnauthenticated?.();

  const payload: unknown = await response.json().catch(() => undefined);
  if (isEnvelope(payload)) {
    const { code, message, details } = payload.error;
    throw new ApiError(response.status, code as ApiErrorCode, message, details ?? []);
  }
  throw new ApiError(response.status, 'INTERNAL_ERROR', 'Unexpected response from the server.');
}

interface Envelope {
  error: { code: string; message: string; details?: FieldIssue[] };
}

function isEnvelope(value: unknown): value is Envelope {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const error = (value as { error: unknown }).error;
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}
