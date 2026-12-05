import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  countUrgentDeadlines,
  getCurrentEpochMs,
} from "@/lib/services/opportunity-service";
import { listSourcesForUser } from "@/lib/services/source-service";
import { AppNav } from "@/components/app-nav";

async function ProtectedShell({ children }: { children: React.ReactNode }) {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const [savedItems, sources] = await Promise.all([
    prisma.savedOpportunity.findMany({
      where: { userId: session.user.id },
      select: { status: true, deadline: true },
    }),
    listSourcesForUser(session.user.id),
  ]);

  const activeSourcesCount = sources.filter((src) => src.enabled).length;
  const urgentDeadlinesCount = countUrgentDeadlines(
    savedItems,
    getCurrentEpochMs()
  );

  return (
    <AppNav
      user={session.user}
      pipelineCount={savedItems.length}
      activeSourcesCount={activeSourcesCount}
      urgentDeadlinesCount={urgentDeadlinesCount}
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
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading workspace...
        </div>
      }
    >
      <ProtectedShell>{children}</ProtectedShell>
    </Suspense>
  );
}
