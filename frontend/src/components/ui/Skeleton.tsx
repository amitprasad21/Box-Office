/** Loading placeholder bar (M5). Containers set aria-busy and a visually hidden live text. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={[
        'rounded-xs bg-skeleton animate-skeleton-pulse motion-reduce:animate-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}
