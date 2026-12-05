import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import {
  getCurrentEpochMs,
  listSavedOpportunities,
} from "@/lib/services/opportunity-service";
import { PipelineBoard } from "@/components/pipeline-board";

export default async function PipelinePage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const initialItems = await listSavedOpportunities(session.user.id);

  return (
    <PipelineBoard
      initialItems={initialItems}
      serverNowMs={getCurrentEpochMs()}
    />
  );
}
