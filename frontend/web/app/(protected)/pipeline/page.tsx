import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import {
  getCurrentEpochMs,
  listSavedOpportunities,
} from "@/lib/services/opportunity-service";
import { PipelineBoard } from "@/components/pipeline-board";
import { SkeletonRow } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Pipeline · OpportunityHub",
};

export default async function PipelinePage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const initialItems = await listSavedOpportunities(session.user.id);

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
      <PipelineBoard
        initialItems={initialItems}
        serverNowMs={getCurrentEpochMs()}
      />
    </Suspense>
  );
}
