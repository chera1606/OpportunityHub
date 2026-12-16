import { EmptyState } from "@/components/ui/empty-state";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--canvas)] px-4 py-12 text-[var(--ink)]">
      <div className="w-full max-w-md">
        <EmptyState
          title="Page not found"
          description="That link doesn't lead to an active workspace page. Head back to Discover matches or your Pipeline."
          actionLabel="Go to Discover"
          actionHref="/dashboard"
          secondaryActionLabel="Open Pipeline"
          secondaryActionHref="/pipeline"
        />
      </div>
    </div>
  );
}
