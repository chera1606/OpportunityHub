import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { getDeadlineSummary } from "@/lib/deadline-utils";
import { prisma } from "@/lib/prisma";
import { getCurrentEpochMs } from "@/lib/services/opportunity-service";
import { listSourcesForUser } from "@/lib/services/source-service";
import { AppNav, type UrgentNavDeadline } from "@/components/app-nav";

async function ProtectedShell({ children }: { children: React.ReactNode }) {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const [savedItems, sources] = await Promise.all([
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

  return (
    <AppNav
      user={session.user}
      pipelineCount={savedItems.length}
      activeSourcesCount={activeSourcesCount}
      urgentDeadlinesCount={urgentItems.length}
      urgentItems={urgentItems}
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
