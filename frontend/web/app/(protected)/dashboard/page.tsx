import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getDeadlineSummary } from "@/lib/deadline-utils";
import { getProfileForUser } from "@/lib/services/profile-service";
import {
  countUrgentDeadlines,
  getCatalogRefreshStatus,
  getCurrentEpochMs,
  listActiveOverrides,
  listSavedOpportunities,
} from "@/lib/services/opportunity-service";
import { listSourcesForUser } from "@/lib/services/source-service";
import {
  makeOpportunityKey,
  snapshotToDashboardItem,
} from "@/lib/dashboard-mappers";
import { DiscoveryWorkspace } from "@/components/discovery-workspace";
import { SkeletonCards } from "@/components/dashboard/skeleton-cards";

export const metadata: Metadata = {
  title: "Discover · OpportunityHub",
};

async function readOnboardingCompletedAt(userId: string): Promise<string | null> {
  try {
    const rows = await prisma.$queryRaw<
      Array<{ onboardingCompletedAt: unknown }>
    >`SELECT "onboardingCompletedAt" FROM "User" WHERE "id" = ${userId} LIMIT 1`;
    const raw = rows[0]?.onboardingCompletedAt;
    if (raw instanceof Date) return raw.toISOString();
    return typeof raw === "string" ? raw : null;
  } catch {
    return null;
  }
}

async function DashboardContent() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const [
    profile,
    saved,
    sources,
    overrides,
    pendingCvCount,
    recentSnapshots,
    onboardingCompletedAt,
  ] = await Promise.all([
    getProfileForUser(session.user.id),
    listSavedOpportunities(session.user.id),
    listSourcesForUser(session.user.id),
    listActiveOverrides(session.user.id),
    prisma.profileEvidence.count({
      where: { userId: session.user.id, status: "document_extracted" },
    }),
    prisma.eligibilityAssessmentRecord.findMany({
      where: { userId: session.user.id },
      orderBy: { evaluatedAt: "desc" },
      take: 25,
    }),
    readOnboardingCompletedAt(session.user.id),
  ]);

  const cookieStore = await cookies();
  const onboardingCookieDone = cookieStore.get("oh_onboarding_done")?.value === "1";
  const hasProfileProgress =
    Boolean(profile.targetRole.trim()) ||
    profile.skills.length > 0 ||
    Boolean(profile.cvFileName) ||
    Boolean(profile.cvText.trim());

  if (!onboardingCompletedAt && !onboardingCookieDone && !hasProfileProgress) {
    redirect("/welcome");
  }

  const savedByKey: Record<string, string> = {};
  const savedByOppId = new Map<string, (typeof saved)[number]>();
  for (const item of saved) {
    savedByKey[makeOpportunityKey(item.title, item.organization)] = item.id;
    if (item.opportunityId) savedByOppId.set(item.opportunityId, item);
  }

  const nowMs = getCurrentEpochMs();
  const seenIds = new Set<string>();
  const dismissedIds = new Set(overrides.dismissedOpportunityIds);
  const initialItems = recentSnapshots
    .filter((snap) => {
      if ((snap.sourceName ?? "").trim().toLowerCase() === "catalog") {
        return false;
      }
      if (dismissedIds.has(snap.opportunityId)) {
        return false;
      }
      if (seenIds.has(snap.opportunityId)) return false;
      seenIds.add(snap.opportunityId);
      return true;
    })
    .map((snap) => {
      const matchedSaved = savedByOppId.get(snap.opportunityId);
      const deadline = matchedSaved?.deadline ?? null;
      const dlSummary = getDeadlineSummary(
        deadline,
        matchedSaved?.status ?? "Discovered",
        nowMs
      );
      return snapshotToDashboardItem({
        opportunityId: snap.opportunityId,
        externalId: snap.externalId,
        sourceName: snap.sourceName,
        title: snap.title,
        organization: snap.organization,
        outcome: snap.outcome,
        fitScore: snap.fitScore,
        eligibilityReportJson: snap.eligibilityReportJson,
        fitReportJson: snap.fitReportJson,
        evaluatedAt: snap.evaluatedAt.toISOString(),
        deadline,
        sourceUrl: matchedSaved?.sourceUrl ?? null,
        daysRemaining: dlSummary.daysLeft,
      });
    });

  const savedSummary = {
    discovered: saved.filter((s) => s.status === "Discovered").length,
    ready: saved.filter((s) => s.status === "Ready").length,
    submitted: saved.filter((s) => s.status === "Submitted").length,
    urgentDeadlines: countUrgentDeadlines(saved, nowMs),
  };

  const upcomingDeadlines = saved
    .filter((item) => item.status !== "Submitted" && item.deadline)
    .map((item) => {
      const dl = getDeadlineSummary(item.deadline, item.status, nowMs);
      return {
        id: item.id,
        title: item.title,
        organization: item.organization,
        deadline: item.deadline ?? "",
        daysRemaining: dl.daysLeft ?? 999,
        outcomeToken: (item.lastOutcome === "ELIGIBLE"
          ? "MATCHED"
          : item.lastOutcome === "NOT_ELIGIBLE"
            ? "MISSING"
            : "NEEDS_CONFIRMATION") as "MATCHED" | "MISSING" | "NEEDS_CONFIRMATION",
      };
    })
    .filter((item) => item.daysRemaining >= 0 && item.daysRemaining <= 30)
    .sort((a, b) => a.daysRemaining - b.daysRemaining)
    .slice(0, 4);

  return (
    <DiscoveryWorkspace
      userId={session.user.id}
      onboardingCompletedAt={onboardingCompletedAt}
      profile={profile}
      initialSavedByKey={savedByKey}
      sources={sources}
      initialOverrideIds={overrides.activeOpportunityIds}
      initialDismissedIds={overrides.dismissedOpportunityIds}
      initialItems={initialItems}
      savedSummary={savedSummary}
      initialDeadlines={upcomingDeadlines}
      pendingCvSuggestions={pendingCvCount}
      initialCatalogMeta={getCatalogRefreshStatus()}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<SkeletonCards count={4} />}>
      <DashboardContent />
    </Suspense>
  );
}
