import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { listSourcesForUser } from "@/lib/services/source-service";
import { AppNav } from "@/components/app-nav";

async function ProtectedShell({ children }: { children: React.ReactNode }) {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const [pipelineCount, sources] = await Promise.all([
    prisma.savedOpportunity.count({ where: { userId: session.user.id } }),
    listSourcesForUser(session.user.id),
  ]);

  const activeSourcesCount = sources.filter((src) => src.enabled).length;

  return (
    <AppNav
      user={session.user}
      pipelineCount={pipelineCount}
      activeSourcesCount={activeSourcesCount}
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
