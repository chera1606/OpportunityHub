import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { getProfileForUser } from "@/lib/services/profile-service";
import { listSavedOpportunities } from "@/lib/services/opportunity-service";
import { listSourcesForUser } from "@/lib/services/source-service";
import { DiscoveryWorkspace } from "@/components/discovery-workspace";

export default async function DashboardPage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const [profile, saved, sources] = await Promise.all([
    getProfileForUser(session.user.id),
    listSavedOpportunities(session.user.id),
    listSourcesForUser(session.user.id),
  ]);

  const savedKeys = saved.map(
    (item) =>
      `${item.title.trim().toLowerCase()}::${item.organization.trim().toLowerCase()}`
  );

  return (
    <DiscoveryWorkspace
      profile={profile}
      initialSavedKeys={savedKeys}
      sources={sources}
    />
  );
}
