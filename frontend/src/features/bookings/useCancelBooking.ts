import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest, type Booking } from '../../lib/api';

/**
 * POST /api/bookings/:id/cancel. Success waits for the bookings refetch, so the card already
 * shows Cancelled (and focus can land on its heading) when the dialog closes.
 */
export function useCancelBooking() {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['bookings', 'me'] }),
      queryClient.invalidateQueries({ queryKey: ['events'] }),
    ]);
  return useMutation({
    mutationFn: (bookingId: string) =>
      apiRequest<Booking>(`/bookings/${bookingId}/cancel`, { method: 'POST' }),
    onSuccess: refresh,
    onError: (error) => {
      // The UI's picture was stale (§6.3 follow-ups): show the server's truth.
      if (error instanceof ApiError && [403, 404, 409].includes(error.status)) void refresh();
    },
  });
}
