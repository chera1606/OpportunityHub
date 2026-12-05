import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { listSavedOpportunities } from "@/lib/services/opportunity-service";
import {
  PipelineBoard,
  type SavedOpportunityItem,
} from "@/components/pipeline-board";

export default async function PipelinePage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const rows = await listSavedOpportunities(session.user.id);
  const initialItems: SavedOpportunityItem[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    organization: row.organization,
    opportunityType: row.opportunityType,
    deadline: row.deadline,
    sourceUrl: row.sourceUrl,
    sourceName: row.sourceName,
    descriptionSummary: row.descriptionSummary,
    fitScore: row.fitScore,
    eligibilityStatus: row.eligibilityStatus,
    rationale: row.rationale,
    status: row.status,
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
  }));

  return <PipelineBoard initialItems={initialItems} />;
}
