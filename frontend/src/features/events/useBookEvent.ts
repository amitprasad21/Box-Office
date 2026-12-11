import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest, type Booking } from '../../lib/api';

/**
 * POST /api/events/:id/book { tickets }. No optimistic update (FRONTEND-ARCHITECTURE §6.4):
 * a 404 or 409 means the UI's picture was stale, so events are refetched.
 */
export function useBookEvent(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tickets: number) =>
      apiRequest<Booking>(`/events/${eventId}/book`, { method: 'POST', body: { tickets } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings', 'me'] });
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
        void queryClient.invalidateQueries({ queryKey: ['events'] });
      }
    },
  });
}
