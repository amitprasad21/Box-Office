import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest, buildQuery, type Category, type Event, type Page } from '../../lib/api';

export const PAGE_SIZE = 12;

/**
 * Normalised search filters (FRONTEND-ARCHITECTURE §6.2): trimmed text, paise, ISO UTC
 * instants, and no empty values, so equal filters always make equal query keys.
 */
export interface EventFilters {
  name?: string;
  venue?: string;
  category?: Category;
  from?: string;
  to?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
}

export function hasFilters(filters: EventFilters): boolean {
  return Object.keys(filters).length > 0;
}

/**
 * Upcoming events, 12 per page. No filter → GET /api/events; any filter →
 * GET /api/events/search (DEC-061). Previous results stay on screen while a new filter
 * loads (M11).
 */
export function useEvents(filters: EventFilters) {
  return useInfiniteQuery({
    queryKey: ['events', filters],
    queryFn: ({ pageParam, signal }) => {
      const path = hasFilters(filters) ? '/events/search' : '/events';
      const query = buildQuery({ ...filters, page: pageParam, pageSize: PAGE_SIZE });
      return apiRequest<Page<Event>>(`${path}${query}`, { signal });
    },
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    placeholderData: keepPreviousData,
  });
}
