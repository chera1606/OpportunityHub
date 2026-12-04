export const PIPELINE_STATUSES = ["Discovered", "Ready", "Submitted"] as const;
export type PipelineStatus = (typeof PIPELINE_STATUSES)[number];
