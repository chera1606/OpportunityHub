import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { getDeadlineSummary } from "@/lib/deadline-utils";
import type { OnboardingProgress } from "@/lib/onboarding-guide";
import { prisma } from "@/lib/prisma";
import { getCurrentEpochMs } from "@/lib/services/opportunity-service";
import { getProfileForUser } from "@/lib/services/profile-service";
import { listSourcesForUser } from "@/lib/services/source-service";
import { AppNav, type UrgentNavDeadline } from "@/components/app-nav";

async function readOnboardingCompletedAt(userId: string): Promise<string | null> {
  try {
    const rows = await prisma.$queryRaw<
      Array<{ onboardingCompletedAt: string | null }>
    >`SELECT "onboardingCompletedAt" FROM "User" WHERE "id" = ${userId} LIMIT 1`;
    return rows[0]?.onboardingCompletedAt ?? null;
  } catch {
    return null;
  }
}

async function ProtectedShell({ children }: { children: React.ReactNode }) {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const [savedItems, sources, profile, matchesCount, onboardingCompletedAt] =
    await Promise.all([
      prisma.savedOpportunity.findMany({
        where: { userId: session.user.id },
        select: {
          id: true,
          title: true,
          organization: true,
          status: true,
          deadline: true,
        },
        orderBy: { deadline: "asc" },
      }),
      listSourcesForUser(session.user.id),
      getProfileForUser(session.user.id),
      prisma.eligibilityAssessmentRecord.count({
        where: { userId: session.user.id },
      }),
      readOnboardingCompletedAt(session.user.id),
    ]);

  const nowMs = getCurrentEpochMs();
  const activeSourcesCount = sources.filter((src) => src.enabled).length;
  const urgentItems: UrgentNavDeadline[] = savedItems
    .filter((item) => {
      if (!item.deadline) return false;
      return (
        getDeadlineSummary(item.deadline, item.status, nowMs).urgency ===
        "urgent"
      );
    })
    .map((item) => ({
      id: item.id,
      title: item.title,
      organization: item.organization,
      deadline: item.deadline ?? "",
    }));

  const onboardingProgress: OnboardingProgress = {
    profileReady:
      Boolean(profile.targetRole.trim()) && profile.skills.length > 0,
    hasActiveSource: activeSourcesCount > 0,
    hasMatches: matchesCount > 0,
    hasSaved: savedItems.length > 0,
  };

  return (
    <AppNav
      user={session.user}
      pipelineCount={savedItems.length}
      activeSourcesCount={activeSourcesCount}
      urgentDeadlinesCount={urgentItems.length}
      urgentItems={urgentItems}
      savedOpportunities={savedItems.map((item) => ({
        id: item.id,
        title: item.title,
        organization: item.organization,
        status: item.status,
      }))}
      onboardingProgress={onboardingProgress}
      onboardingCompletedAt={onboardingCompletedAt}
    >
      {children}
    </AppNav>
  );
}

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--canvas)] text-sm text-[var(--ink-muted)]">
          Loading workspace...
        </div>
      }
    >
      <ProtectedShell>{children}</ProtectedShell>
    </Suspense>
  );
}
