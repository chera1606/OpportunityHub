export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-[6px] bg-[var(--surface-muted)] animate-pulse ${className}`}
    />
  );
}

export function SkeletonRow() {
  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-between gap-4 border-b border-[var(--border)] py-3.5 last:border-b-0"
    >
      <div className="flex items-center gap-3 flex-1">
        <Skeleton className="h-8 w-8 rounded-[6px] shrink-0" />
        <div className="space-y-1.5 flex-1 max-w-sm">
          <Skeleton className="h-3.5 w-44" />
          <Skeleton className="h-3 w-64" />
        </div>
      </div>
      <Skeleton className="h-6 w-20" />
    </div>
  );
}
