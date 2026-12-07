export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading opportunities" className="space-y-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2.5 animate-pulse"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1">
              <div className="h-7 w-7 rounded-[6px] bg-[var(--surface-muted)]" />
              <div className="h-4 w-56 rounded-[6px] bg-[var(--surface-muted)]" />
            </div>
            <div className="h-5 w-20 rounded-[6px] bg-[var(--surface-muted)]" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-5 w-24 rounded-[6px] bg-[var(--surface-muted)]" />
            <div className="h-5 w-20 rounded-[6px] bg-[var(--surface-muted)]" />
            <div className="ml-auto h-3 w-20 rounded-[6px] bg-[var(--surface-muted)]" />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-5 w-14 rounded-[6px] bg-[var(--surface-muted)]" />
            <div className="h-5 w-16 rounded-[6px] bg-[var(--surface-muted)]" />
            <div className="h-5 w-20 rounded-[6px] bg-[var(--surface-muted)]" />
          </div>
        </div>
      ))}
    </div>
  );
}
