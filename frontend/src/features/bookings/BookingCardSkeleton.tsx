import { Skeleton } from '../../components/ui/Skeleton';

/** Mirrors BookingCard (DESIGN-SYSTEM §13.12). */
export function BookingCardSkeleton() {
  return (
    <li aria-hidden="true" className="flex flex-col rounded-md bg-surface shadow-card md:flex-row">
      <div className="flex flex-1 flex-col gap-3 p-4 pb-6 md:p-5">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-3.5 w-2/3" />
        <Skeleton className="h-3.5 w-2/5" />
        <Skeleton className="h-3.5 w-1/3" />
      </div>
      <div className="flex h-[7.5rem] flex-col justify-center gap-3 border-t border-line px-4 md:h-auto md:w-44 md:border-t-0 md:border-l md:py-5">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-5 w-24" />
      </div>
    </li>
  );
}
