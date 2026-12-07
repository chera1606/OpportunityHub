import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { listSourcesForUser } from "@/lib/services/source-service";
import { SourcesManager } from "@/components/sources-manager";

export const metadata: Metadata = {
  title: "Job Sources · OpportunityHub",
};

export default async function SourcesPage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const sources = await listSourcesForUser(session.user.id);
  return <SourcesManager initialSources={sources} />;
}
