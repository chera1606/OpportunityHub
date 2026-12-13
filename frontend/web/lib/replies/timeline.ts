import type { EmployerReply, SavedApplicationOption, TimelineStage } from "@/lib/replies/types";
import { CATEGORY_TO_TIMELINE, TIMELINE_STAGES } from "@/lib/replies/types";

export interface TimelineNode {
  stage: TimelineStage;
  label: string;
  status: "done" | "current" | "upcoming";
  at: string | null;
  note: string | null;
}

const STAGE_COPY: Record<TimelineStage, string> = {
  applied: "You submitted this application",
  acknowledged: "They confirmed they received it",
  assessment: "Test, take-home, or documents",
  interview: "Conversation scheduled or held",
  decision: "Offer or closed loop",
};

export function buildApplicationTimeline(
  application: SavedApplicationOption,
  replies: EmployerReply[]
): TimelineNode[] {
  const live = replies.filter((r) => r.reviewStatus !== "dismissed");
  const reached = new Set<TimelineStage>(["applied"]);
  const latestAt: Partial<Record<TimelineStage, string>> = {
    applied: application.appliedAt ?? undefined,
  };
  const note: Partial<Record<TimelineStage, string>> = {
    applied: application.appliedAt
      ? "Logged from your pipeline"
      : "Marked as applied in the hub",
  };

  for (const reply of live) {
    const stage = CATEGORY_TO_TIMELINE[reply.category];
    reached.add(stage);
    const prev = latestAt[stage];
    if (!prev || reply.receivedAt > prev) {
      latestAt[stage] = reply.receivedAt;
      note[stage] = reply.summary;
    }
  }

  let current: TimelineStage = "applied";
  for (const stage of TIMELINE_STAGES) {
    if (reached.has(stage)) current = stage;
  }

  return TIMELINE_STAGES.map((stage) => {
    const done = reached.has(stage) && stage !== current;
    const isCurrent = stage === current;
    return {
      stage,
      label: STAGE_COPY[stage],
      status: done ? "done" : isCurrent ? "current" : "upcoming",
      at: latestAt[stage] ?? null,
      note: note[stage] ?? null,
    };
  });
}
