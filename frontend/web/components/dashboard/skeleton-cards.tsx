export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading opportunities" className="grid gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 lg:p-5 space-y-3 motion-safe:animate-pulse"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 flex-1 min-w-0">
              <div className="h-10 w-10 shrink-0 rounded-[8px] bg-[var(--surface-muted)]" />
              <div className="space-y-2 flex-1 min-w-0">
                <div className="h-4 w-3/4 rounded-[6px] bg-[var(--surface-muted)]" />
                <div className="h-3 w-1/2 rounded-[6px] bg-[var(--surface-muted)]" />
              </div>
            </div>
            <div className="h-11 w-11 shrink-0 rounded-[8px] bg-[var(--surface-muted)]" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="h-5 w-24 rounded-[6px] bg-[var(--surface-muted)]" />
            <div className="h-5 w-20 rounded-[6px] bg-[var(--surface-muted)]" />
            <div className="h-5 w-16 rounded-[6px] bg-[var(--surface-muted)]" />
          </div>
          <div className="h-8 w-full rounded-[6px] bg-[var(--surface-muted)]" />
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
            <div className="h-8 w-36 rounded-[6px] bg-[var(--surface-muted)]" />
            <div className="flex items-center gap-2">
              <div className="h-8 w-16 rounded-[6px] bg-[var(--surface-muted)]" />
              <div className="h-8 w-20 rounded-[6px] bg-[var(--surface-muted)]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
