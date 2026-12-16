import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  getCurrentEpochMs,
  listSavedOpportunities,
} from "@/lib/services/opportunity-service";
import { getProfileForUser } from "@/lib/services/profile-service";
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

  const [initialItems, profile, matchesCount] = await Promise.all([
    listSavedOpportunities(session.user.id),
    getProfileForUser(session.user.id),
    prisma.eligibilityAssessmentRecord.count({
      where: { userId: session.user.id },
    }),
  ]);

  const profileReady =
    Boolean(profile.targetRole.trim()) && profile.skills.length > 0;
  const earlierStepsDone = profileReady && matchesCount > 0;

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
        onboardingStepLabel={
          initialItems.length === 0 && earlierStepsDone
            ? "Step 3 of 3 · Track"
            : null
        }
      />
    </Suspense>
  );
}
