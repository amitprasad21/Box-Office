import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest, type Category, type Event } from '../../lib/api';

/** POST /api/events body (API-SPECIFICATION §5.6). Never carries seatsAvailable. */
export interface CreateEventBody {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPriceCents: number;
  capacity: number;
  description?: string;
  imageUrl?: string;
}

/** PUT /api/events/:id body: a full replacement without seat fields (§5.7, DEC-013, DEC-058). */
export interface UpdateEventBody {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPriceCents: number;
  description: string | null;
  imageUrl: string | null;
}

const EVENTS: readonly unknown[] = ['events'];
const MY_BOOKINGS: readonly unknown[] = ['bookings', 'me'];

const eventPath = (id: string) => `/events/${encodeURIComponent(id)}`;

function invalidate(queryClient: QueryClient, keys: (readonly unknown[])[]) {
  return Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

/** A 404 or 409 means the screen's picture was stale: refetch the server's truth (§6.3). */
function isStale(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 409);
}

/** Create (no id) or full-replacement update (id). Invalidates ['events'] (FRONTEND-ARCH §6.3). */
export function useSaveEvent(eventId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateEventBody | UpdateEventBody) =>
      eventId
        ? apiRequest<Event>(eventPath(eventId), { method: 'PUT', body })
        : apiRequest<Event>('/events', { method: 'POST', body }),
    onSuccess: () => void invalidate(queryClient, [EVENTS]),
    onError: (error) => {
      if (isStale(error)) void invalidate(queryClient, [EVENTS]);
    },
  });
}

/** POST /api/events/:id/add-seats; the 200 response replaces the preview (§7.2). */
export function useAddSeats(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (seats: number) =>
      apiRequest<Event>(`${eventPath(eventId)}/add-seats`, { method: 'POST', body: { seats } }),
    onSuccess: () => void invalidate(queryClient, [EVENTS]),
    onError: (error) => {
      if (isStale(error)) void invalidate(queryClient, [EVENTS]);
    },
  });
}

/**
 * DELETE /api/events/:id (soft delete). Invalidates ['events'] and ['bookings','me'] because
 * an upcoming event's confirmed bookings, possibly the admin's own, are cancelled (DEC-061).
 * Success waits for the refetch, so the row is gone before the dialog closes.
 */
export function useDeleteEvent(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<void>(eventPath(eventId), { method: 'DELETE' }),
    onSuccess: () => invalidate(queryClient, [EVENTS, MY_BOOKINGS]),
    onError: (error) => {
      if (isStale(error)) void invalidate(queryClient, [EVENTS, MY_BOOKINGS]);
    },
  });
}
