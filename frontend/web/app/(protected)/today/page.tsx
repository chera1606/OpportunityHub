import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { getDeadlineSummary } from "@/lib/deadline-utils";
import { prisma } from "@/lib/prisma";
import { getCurrentEpochMs, listSavedOpportunities } from "@/lib/services/opportunity-service";
import { getProfileForUser } from "@/lib/services/profile-service";
import { listSourcesForUser } from "@/lib/services/source-service";
import {
  buildSetupJourneySteps,
  selectNextBestAction,
  type TodayDeadlineItem,
  type TodayMatchItem,
} from "@/lib/today-briefing";
import { TodayWorkspace } from "@/components/today/today-workspace";

export const metadata: Metadata = {
  title: "Today · OpportunityHub",
};

export default async function TodayPage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const [profile, saved, sources, pendingCvCount, recentSnapshots] =
    await Promise.all([
      getProfileForUser(session.user.id),
      listSavedOpportunities(session.user.id),
      listSourcesForUser(session.user.id),
      prisma.profileEvidence.count({
        where: { userId: session.user.id, status: "document_extracted" },
      }),
      prisma.eligibilityAssessmentRecord.findMany({
        where: { userId: session.user.id },
        orderBy: { evaluatedAt: "desc" },
        take: 25,
      }),
    ]);

  const nowMs = getCurrentEpochMs();
  const activeSourcesCount = sources.filter((s) => s.enabled).length;

  const seenOppIds = new Set<string>();
  const nonCatalogMatches = recentSnapshots.filter((snap) => {
    if ((snap.sourceName ?? "").trim().toLowerCase() === "catalog") return false;
    if (seenOppIds.has(snap.opportunityId)) return false;
    seenOppIds.add(snap.opportunityId);
    return true;
  });

  const topMatches: TodayMatchItem[] = nonCatalogMatches
    .filter((snap) => snap.outcome === "ELIGIBLE")
    .slice(0, 3)
    .map((snap) => ({
      opportunityId: snap.opportunityId,
      title: snap.title,
      organization: snap.organization,
      sourceName: snap.sourceName || "Source",
      fitScore: snap.fitScore,
      outcome: snap.outcome,
    }));

  const deadlines: TodayDeadlineItem[] = saved
    .filter((item) => item.status !== "Submitted" && item.deadline)
    .map((item) => {
      const summary = getDeadlineSummary(item.deadline, item.status, nowMs);
      return {
        id: item.id,
        title: item.title,
        organization: item.organization,
        deadline: item.deadline ?? "",
        daysLeft: summary.daysLeft,
        urgency: summary.urgency,
        status: item.status,
      };
    })
    .filter((d) => d.daysLeft === null || d.daysLeft <= 30)
    .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999))
    .slice(0, 5);

  const urgentDeadlines = deadlines.filter(
    (d) => d.urgency === "urgent" || d.urgency === "overdue"
  );

  const hasCoreProfile =
    Boolean(profile.targetRole.trim()) && profile.skills.length > 0;
  const hasCvOrExperience = Boolean(
    profile.cvFileName ||
      (profile.cvText ?? "").trim() ||
      profile.experienceRecords.length > 0
  );
  const hasAuth = (profile.workAuthorizations ?? []).length > 0;
  const hasLinks = Boolean(
    (profile.githubUrl ?? "").trim() || (profile.linkedinUrl ?? "").trim()
  );

  const readinessChecks = [
    hasCoreProfile,
    hasCvOrExperience,
    hasAuth,
    pendingCvCount === 0,
    hasLinks,
  ];
  const readinessPercent = Math.round(
    (readinessChecks.filter(Boolean).length / 5) * 100
  );

  const readyCount = saved.filter((s) => s.status === "Ready").length;
  const discoveredCount = saved.filter((s) => s.status === "Discovered").length;
  const submittedCount = saved.filter((s) => s.status === "Submitted").length;
  const waitingCount = saved.filter(
    (s) =>
      s.status === "Submitted" &&
      (!s.outcomeStage || s.outcomeStage === "Applied")
  ).length;

  const briefingInput = {
    hasCoreProfile,
    hasCvOrExperience,
    pendingCvCount,
    activeSourcesCount,
    matchesCount: nonCatalogMatches.length,
    savedCount: saved.length,
    readyCount,
    urgentDeadlines,
  };

  const nextAction = selectNextBestAction(briefingInput);
  const journeySteps = buildSetupJourneySteps(briefingInput);
  const firstName = profile.name?.trim().split(/\s+/)[0] || null;

  return (
    <TodayWorkspace
      firstName={firstName}
      readinessPercent={readinessPercent}
      nextAction={nextAction}
      journeySteps={journeySteps}
      deadlines={deadlines}
      topMatches={topMatches}
      pipelineCounts={{
        discovered: discoveredCount,
        ready: readyCount,
        submitted: submittedCount,
        waiting: waitingCount,
      }}
    />
  );
}
