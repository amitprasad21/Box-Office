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

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

const TOKEN_KEY = 'auth.token';

function baseUrl(): string {
  return `${import.meta.env.VITE_API_URL ?? ''}/api`;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${baseUrl()}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
