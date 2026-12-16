import type {
  AgentExecutionTrace,
  CollectionReport,
  OpportunityRecommendation,
} from "@/lib/types/ai";

export type StreamStepStatus = "running" | "done" | "error";

export interface Citation {
  title: string;
  organization?: string;
  opportunityId?: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
  snippet?: string | null;
}

export type OpportunityMatch = OpportunityRecommendation;

export type StreamEvent =
  | { type: "start"; runId: string; sessionId?: string }
  | {
      type: "step";
      id: string;
      label: string;
      status: StreamStepStatus;
      detail?: string;
      durationMs?: number;
    }
  | {
      type: "tool";
      id: string;
      name: string;
      summary: string;
      status: StreamStepStatus;
    }
  | { type: "token"; text: string }
  | { type: "result"; kind: "opportunity"; data: OpportunityMatch }
  | { type: "source"; name: string; fetched: number; error?: string }
  | { type: "progress"; done: number; total: number; stage: string }
  | { type: "citations"; items: Citation[] }
  | { type: "suggestions"; items: string[] }
  | {
      type: "done";
      summary?: CollectionReport | Record<string, unknown>;
      trace?: AgentExecutionTrace;
      turnNumber?: number;
      historyLength?: number;
    }
  | { type: "error"; code: string; message: string; retryable: boolean };
