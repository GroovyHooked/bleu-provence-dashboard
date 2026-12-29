export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-sand/70 dark:bg-midnight-elevated ${className}`}
    />
  );
}
