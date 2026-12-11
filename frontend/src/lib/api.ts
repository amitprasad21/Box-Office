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

  return parseResponse<T>(response, path);
}

/** 2xx → parsed JSON (204 → undefined); anything else → ApiError (after the 401 hook). */
async function parseResponse<T>(response: Response, path: string): Promise<T> {
  if (response.ok) {
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  // A 401 on login/register is a form error; anywhere else the session has ended (DEC-060).
  if (response.status === 401 && !path.startsWith('/auth/')) onUnauthenticated?.();

  const payload: unknown = await response.json().catch(() => undefined);
  throw toApiError(response.status, payload);
}

function toApiError(status: number, payload: unknown): ApiError {
  if (!isEnvelope(payload)) {
    return new ApiError(status, 'INTERNAL_ERROR', 'Unexpected response from the server.');
  }
  const { code, message, details } = payload.error;
  return new ApiError(status, code as ApiErrorCode, message, Array.isArray(details) ? details : []);
}

interface Envelope {
  error: { code: string; message: string; details?: unknown };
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

/** Turns VALIDATION_ERROR details into { field: message } for forms (first message per field). */
export function fieldErrors(error: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_ERROR') return result;
  for (const { field, message } of error.details) {
    if (!(field in result)) result[field] = message;
  }
  return result;
}

export type QueryValue = string | number | boolean | null | undefined;

/**
 * "?a=1&b=x" from the given params, omitting undefined, null and empty values; user input
 * is always encoded by URLSearchParams. Returns "" when nothing is left.
 */
export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || String(value).trim() === '') continue;
    search.append(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}
