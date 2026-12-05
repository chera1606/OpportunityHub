export const PIPELINE_STATUSES = ["Discovered", "Ready", "Submitted"] as const;
export type PipelineStatus = (typeof PIPELINE_STATUSES)[number];

export const SUBMISSION_CHANNELS = [
  "web_form",
  "email",
  "portal",
  "telegram",
  "unknown",
] as const;
export type SubmissionChannel = (typeof SUBMISSION_CHANNELS)[number];

export const OUTCOME_STAGES = [
  "Pending",
  "Applied",
  "Screening",
  "Interviewing",
  "Offer",
  "Rejected",
] as const;
export type OutcomeStage = (typeof OUTCOME_STAGES)[number];

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}
