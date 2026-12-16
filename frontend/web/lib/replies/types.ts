export const REPLY_CATEGORIES = [
  "confirmation",
  "assessment",
  "interview_invite",
  "document_request",
  "offer",
  "rejection",
  "other",
] as const;
export type ReplyCategory = (typeof REPLY_CATEGORIES)[number];

export const SCAM_RISK_LEVELS = ["low", "medium", "high"] as const;
export type ScamRiskLevel = (typeof SCAM_RISK_LEVELS)[number];

export const TIMELINE_STAGES = [
  "applied",
  "acknowledged",
  "assessment",
  "interview",
  "decision",
] as const;
export type TimelineStage = (typeof TIMELINE_STAGES)[number];

export const PROPOSED_OUTCOME_STAGES = [
  "Applied",
  "Screening",
  "Interviewing",
  "Offer",
  "Rejected",
] as const;
export type ProposedOutcomeStage = (typeof PROPOSED_OUTCOME_STAGES)[number];

export const REPLY_SOURCES = ["paste", "forward"] as const;
export type ReplySource = (typeof REPLY_SOURCES)[number];

export const REVIEW_STATUSES = [
  "unread",
  "needs_review",
  "approved",
  "dismissed",
] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export type ProposedActionKind =
  | "draft_reply"
  | "set_reminder"
  | "update_status"
  | "gentle_message"
  | "scam_warning"
  | "follow_up_draft";

export interface ProposedAction {
  kind: ProposedActionKind;
  title: string;
  detail: string;
  draftSubject?: string | null;
  draftBody?: string | null;
  eventTitle?: string | null;
  eventAt?: string | null;
  outcomeStage?: ProposedOutcomeStage | null;
}

export interface SavedApplicationOption {
  id: string;
  title: string;
  organization: string;
  outcomeStage: string;
  appliedAt?: string | null;
  demo?: boolean;
}

export interface EmployerReply {
  id: string;
  source: ReplySource;
  senderName: string;
  senderEmail: string;
  subject: string;
  body: string;
  receivedAt: string;
  matchedApplicationId: string | null;
  matchConfidence: number;
  matchNeedsConfirm: boolean;
  category: ReplyCategory;
  summary: string;
  scamRisk: ScamRiskLevel;
  scamWarnings: string[];
  proposedActions: ProposedAction[];
  proposedOutcomeStage: ProposedOutcomeStage | null;
  gentleMessage: string | null;
  reviewStatus: ReviewStatus;
  approvedActionKinds: ProposedActionKind[];
  notificationSeen: boolean;
}

export interface RepliesSetupState {
  completed: boolean;
  pasteEnabled: boolean;
  forwardEnabled: boolean;
  inboxLaterNoted: boolean;
  forwardAddress: string;
  notifyInHub: boolean;
  samplesDismissed: boolean;
}

export interface ApprovedReminder {
  id: string;
  replyId: string;
  applicationId: string | null;
  title: string;
  at: string;
  createdAt: string;
}

export interface RepliesState {
  setup: RepliesSetupState;
  applications: SavedApplicationOption[];
  replies: EmployerReply[];
  reminders: ApprovedReminder[];
}

export const CATEGORY_LABEL: Record<ReplyCategory, string> = {
  confirmation: "Confirmation",
  assessment: "Test / assessment",
  interview_invite: "Interview invite",
  document_request: "Documents requested",
  offer: "Offer",
  rejection: "Decision",
  other: "Other",
};

export const CATEGORY_TO_TIMELINE: Record<ReplyCategory, TimelineStage> = {
  confirmation: "acknowledged",
  assessment: "assessment",
  interview_invite: "interview",
  document_request: "assessment",
  offer: "decision",
  rejection: "decision",
  other: "acknowledged",
};

export const CATEGORY_TO_OUTCOME: Record<
  ReplyCategory,
  ProposedOutcomeStage | null
> = {
  confirmation: "Applied",
  assessment: "Screening",
  interview_invite: "Interviewing",
  document_request: "Screening",
  offer: "Offer",
  rejection: "Rejected",
  other: null,
};

export const TIMELINE_LABEL: Record<TimelineStage, string> = {
  applied: "Applied",
  acknowledged: "Acknowledged",
  assessment: "Assessment",
  interview: "Interview",
  decision: "Decision",
};

export const QUIET_DAYS_THRESHOLD = 12;
