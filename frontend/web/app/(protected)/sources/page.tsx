import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { listSourcesForUser } from "@/lib/services/source-service";
import { SourcesManager } from "@/components/sources-manager";

export default async function SourcesPage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const sources = await listSourcesForUser(session.user.id);
  return <SourcesManager initialSources={sources} />;
}
