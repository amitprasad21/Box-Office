import { useQuery } from '@tanstack/react-query';
import { apiRequest, type Booking } from '../../lib/api';

/** GET /api/bookings/me: the caller's bookings, newest first, not paginated (DEC-024). */
export function useMyBookings() {
  return useQuery({
    queryKey: ['bookings', 'me'],
    queryFn: ({ signal }) => apiRequest<{ items: Booking[] }>('/bookings/me', { signal }),
  });
}
