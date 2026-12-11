import { useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest, buildQuery, type Event, type Page } from '../../lib/api';

/** 50 is the API maximum (DEC-058). */
export const ADMIN_PAGE_SIZE = 50;

export const adminEventsKey = ['events', { includePast: true }] as const;

/** Every non-deleted event, past ones included, for /admin/events (DEC-021, FRONTEND-ARCH §6.2). */
export function useAdminEvents() {
  return useInfiniteQuery({
    queryKey: adminEventsKey,
    queryFn: ({ pageParam, signal }) =>
      apiRequest<Page<Event>>(
        `/events${buildQuery({ includePast: true, page: pageParam, pageSize: ADMIN_PAGE_SIZE })}`,
        { signal },
      ),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });
}
