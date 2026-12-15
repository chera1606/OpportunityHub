"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { InlineStatus } from "@/components/ui/inline-status";

export default function ProtectedErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Protected workspace error:", error);
  }, [error]);

  return (
    <div className="max-w-xl mx-auto py-12 space-y-4">
      <InlineStatus
        variant="error"
        title="Something went wrong loading this page"
        message={
          process.env.NODE_ENV === "development" && error?.message
            ? `This temporary issue shouldn't affect your saved opportunities or profile. (${error.message})`
            : "This temporary issue shouldn't affect your saved opportunities or profile. Try loading again or return to Discover."
        }
        actionLabel="Try again"
        onAction={reset}
      />
      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={reset}>
          Reload view
        </Button>
        <Link
          href="/dashboard"
          className="inline-flex min-h-[36px] items-center rounded-[8px] px-3 py-1.5 text-sm font-medium text-[var(--accent)] underline underline-offset-2"
        >
          Return to Discover
        </Link>
      </div>
    </div>
  );
}
