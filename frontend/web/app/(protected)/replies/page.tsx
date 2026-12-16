import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { RepliesWorkspace } from "@/components/replies/replies-workspace";
import { SkeletonRow } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Replies · OpportunityHub",
};

export default async function RepliesPage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  return (
    <Suspense
      fallback={
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-4 divide-y divide-[var(--border)]">
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </div>
      }
    >
      <RepliesWorkspace userId={session.user.id} />
    </Suspense>
  );
}
