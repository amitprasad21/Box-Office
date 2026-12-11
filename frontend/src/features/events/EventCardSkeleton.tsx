import { Skeleton } from '../../components/ui/Skeleton';

/** Mirrors EventCard so the reveal causes no layout shift (DESIGN-SYSTEM §13.12). */
export function EventCardSkeleton() {
  return (
    <li aria-hidden="true" className="flex flex-col rounded-md bg-surface shadow-card">
      <Skeleton className="aspect-[16/10] rounded-t-md rounded-b-none" />
      <div className="flex flex-col gap-3 p-4 pb-6">
        <Skeleton className="h-[22px] w-[70%]" />
        <Skeleton className="h-3.5 w-1/2" />
        <Skeleton className="h-3.5 w-2/5" />
      </div>
      <div className="flex h-[7.5rem] flex-col justify-center gap-3 border-t border-line px-4 py-3">
        <Skeleton className="h-4 w-1/3" />
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-3.5 w-2/5" />
          <Skeleton className="h-10 w-20 rounded-sm" />
        </div>
      </div>
    </li>
  );
}
