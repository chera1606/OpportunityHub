import type { StatusToken } from "@/components/ui/status-pill";
import type { SavedOpportunityDto } from "@/lib/services/opportunity-service";
import type { PipelineStatus, SubmissionChannel } from "@/lib/types/pipeline";

export type SavedOpportunityItem = SavedOpportunityDto;
export type PipelineViewMode = "launchpad" | "board" | "deadlines";
export type PipelineKpiFilter =
  | "all"
  | "closing_soon"
  | "ready"
  | "submitted"
  | "waiting";

export const CHANNEL_LABELS: Record<SubmissionChannel, string> = {
  web_form: "Web form",
  email: "Email",
  portal: "Portal",
  telegram: "Telegram / Direct",
  unknown: "Unspecified",
};

export function resolvePipelineOutcomeToken(
  item: Pick<SavedOpportunityItem, "lastOutcome" | "eligibilityStatus">
): { token: StatusToken; label: string } {
  const raw = (item.lastOutcome ?? item.eligibilityStatus ?? "").toUpperCase();
  if (raw === "ELIGIBLE") {
    return { token: "MATCHED", label: "Eligible" };
  }
  if (raw === "NOT_ELIGIBLE" || raw === "NOT ELIGIBLE") {
    return { token: "MISSING", label: "Not eligible" };
  }
  if (raw === "NEEDS_REVIEW") {
    return { token: "NEEDS_CONFIRMATION", label: "Needs your input" };
  }
  if (raw === "POTENTIALLY_ELIGIBLE" || raw === "POTENTIALLY ELIGIBLE") {
    return { token: "NEEDS_CONFIRMATION", label: "Possibly eligible" };
  }
  return { token: "COMMUNITY", label: "Unassessed" };
}

export function isWaitingOutcome(stage: string): boolean {
  return (
    stage === "Applied" || stage === "Screening" || stage === "Interviewing"
  );
}

export function isOutcomeHighlight(stage: string): boolean {
  return (
    stage === "Screening" ||
    stage === "Interviewing" ||
    stage === "Offer" ||
    stage === "Rejected"
  );
}

export function isValidPipelineStatus(value: string): value is PipelineStatus {
  return value === "Discovered" || value === "Ready" || value === "Submitted";
}

export function computePrepProgress(item: SavedOpportunityItem): {
  percent: number;
  completedSteps: number;
  nextLabel: string;
} {
  if (item.status === "Submitted") {
    return { percent: 100, completedSteps: 4, nextLabel: "Submitted" };
  }
  const doneChecklist = item.checklist.filter((c) => c.done).length;
  const totalChecklist = item.checklist.length;
  const checklistStarted =
    totalChecklist > 0 && doneChecklist === totalChecklist;
  const hasPrepDraft = Boolean(item.prepPack);
  const approved = item.prepApproved || item.status === "Ready";

  let score = 25;
  let steps = 1;
  if (doneChecklist > 0 || totalChecklist > 0) {
    score += checklistStarted ? 25 : 15;
    if (checklistStarted) steps = 2;
  }
  if (hasPrepDraft) {
    score += 25;
    steps = Math.max(steps, 3);
  }
  if (approved) {
    score += 15;
    steps = Math.max(steps, 3);
  }
  const nextLabel = !hasPrepDraft
    ? "Generate tailored draft"
    : !item.prepApproved
      ? "Review & approve draft"
      : totalChecklist > 0 && doneChecklist < totalChecklist
        ? `Finish ${totalChecklist - doneChecklist} checklist step(s)`
        : "Ready to submit";

  return {
    percent: Math.min(95, score),
    completedSteps: steps,
    nextLabel,
  };
}
