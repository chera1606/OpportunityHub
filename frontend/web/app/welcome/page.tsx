import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { getProfileForUser } from "@/lib/services/profile-service";
import { listSourcesForUser } from "@/lib/services/source-service";
import { HubIntroStage } from "@/components/onboarding/hub-intro-stage";

export const metadata: Metadata = {
  title: "Welcome · OpportunityHub",
};

async function WelcomeGate() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }
  const [profile, sources] = await Promise.all([
    getProfileForUser(session.user.id),
    listSourcesForUser(session.user.id),
  ]);
  return (
    <HubIntroStage
      userId={session.user.id}
      profile={profile}
      sources={sources}
    />
  );
}

export default function WelcomeIntroPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#18181b] text-[#faf8f5] flex items-center justify-center text-xs font-mono uppercase tracking-widest">
          Loading…
        </div>
      }
    >
      <WelcomeGate />
    </Suspense>
  );
}
