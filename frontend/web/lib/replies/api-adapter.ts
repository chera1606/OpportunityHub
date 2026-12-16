import type { EmailReplyDto } from "@/lib/services/email-reply-service";
import {
  PROPOSED_OUTCOME_STAGES,
  type EmployerReply,
  type ProposedAction,
  type ProposedOutcomeStage,
  type ReplyCategory,
  type ScamRiskLevel,
} from "@/lib/replies/types";

const VALID_CATEGORIES = new Set<ReplyCategory>([
  "confirmation",
  "assessment",
  "interview_invite",
  "document_request",
  "offer",
  "rejection",
  "other",
]);

const VALID_STAGES = new Set<string>(PROPOSED_OUTCOME_STAGES);

function parseSender(rawSender: string): { name: string; email: string } {
  const trimmed = (rawSender || "").trim();
  const angleMatch = trimmed.match(/^(.*?)<([^>]+)>$/);
  if (angleMatch) {
    return {
      name: angleMatch[1].trim() || angleMatch[2].trim(),
      email: angleMatch[2].trim(),
    };
  }
  if (trimmed.includes("@")) {
    return { name: trimmed.split("@")[0] || trimmed, email: trimmed };
  }
  return { name: trimmed || "Employer", email: "" };
}

export function mapEmailReplyDtoToUi(dto: EmailReplyDto): EmployerReply {
  const { name, email } = parseSender(dto.sender);
  const category: ReplyCategory = VALID_CATEGORIES.has(dto.category as ReplyCategory)
    ? (dto.category as ReplyCategory)
    : "other";
  const scamRisk: ScamRiskLevel =
    dto.scamRisk === "high" || dto.scamRisk === "medium" ? dto.scamRisk : "low";
  const outcomeStage: ProposedOutcomeStage | null =
    dto.proposedOutcomeStage && VALID_STAGES.has(dto.proposedOutcomeStage)
      ? (dto.proposedOutcomeStage as ProposedOutcomeStage)
      : null;

  const proposedActions: ProposedAction[] = [];

  if (scamRisk !== "low" && dto.scamWarnings.length > 0) {
    proposedActions.push({
      kind: "scam_warning",
      title:
        scamRisk === "high"
          ? "Scam warning — do not pay or share sensitive info"
          : "Verify sender carefully",
      detail: dto.scamWarnings.join(" "),
    });
  }

  if (dto.proposedDraftBody) {
    proposedActions.push({
      kind: "draft_reply",
      title: dto.proposedDraftSubject || "Suggested reply draft",
      detail: dto.proposedActionSummary || "Review and copy this draft before sending.",
      draftSubject: dto.proposedDraftSubject ?? undefined,
      draftBody: dto.proposedDraftBody,
    });
  }

  if (dto.proposedEventTitle || dto.proposedEventDate) {
    proposedActions.push({
      kind: "set_reminder",
      title: dto.proposedEventTitle || "Interview / assessment reminder",
      detail: "Add this date to your calendar so you don't miss it.",
      eventAt: dto.proposedEventDate ?? undefined,
    });
  }

  if (outcomeStage) {
    proposedActions.push({
      kind: "update_status",
      title: `Move application stage to ${outcomeStage}`,
      detail: dto.proposedActionSummary || "Updates your pipeline stage once you approve.",
      outcomeStage,
    });
  }

  if (dto.gentleMessage) {
    proposedActions.push({
      kind: "gentle_message",
      title: "A quick note",
      detail: dto.gentleMessage,
    });
  }

  const reviewStatus =
    dto.approvalStatus === "approved"
      ? "approved"
      : dto.approvalStatus === "dismissed"
        ? "dismissed"
        : dto.isRead
          ? "needs_review"
          : "unread";

  return {
    id: dto.id,
    source: dto.ingestionSource === "forward" ? "forward" : "paste",
    senderName: name,
    senderEmail: email,
    subject: dto.subject || "(no subject)",
    body: dto.bodyText,
    receivedAt: dto.receivedAt,
    matchedApplicationId: dto.savedOpportunityId,
    matchConfidence: dto.savedOpportunityId ? 0.9 : 0,
    matchNeedsConfirm: !dto.savedOpportunityId,
    category,
    summary: dto.summary,
    scamRisk,
    scamWarnings: dto.scamWarnings,
    proposedActions,
    proposedOutcomeStage: outcomeStage,
    gentleMessage: dto.gentleMessage ?? null,
    reviewStatus,
    approvedActionKinds:
      dto.approvalStatus === "approved"
        ? proposedActions.map((a) => a.kind)
        : [],
    notificationSeen: dto.isRead,
  };
}
