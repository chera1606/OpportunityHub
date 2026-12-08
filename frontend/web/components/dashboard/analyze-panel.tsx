"use client";

import type { FormEvent } from "react";
import type {
  StreamErrorState,
  StreamRunStatus,
  StreamStepItem,
} from "@/hooks/use-event-stream";
import type { UrlAnalysisResponse } from "@/lib/types/ai";
import { inferTrustTier } from "@/lib/trust-heuristics";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InlineStatus } from "@/components/ui/inline-status";
import { LiveSteps } from "@/components/ui/live-steps";
import { StatusPill, type StatusToken } from "@/components/ui/status-pill";
import { TraceViewer } from "@/components/trace-viewer";

function classifyTelegramHint(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes("t.me") && !host.includes("telegram.me")) return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    const cleaned = parts[0]?.toLowerCase() === "s" ? parts.slice(1) : parts;
    if (!cleaned.length) return null;
    if (cleaned[0].startsWith("+") || cleaned[0].toLowerCase() === "joinchat") {
      return "Invite link detected: private Telegram invites cannot be opened. Paste the job text below.";
    }
    if (cleaned.length === 1) {
      return "Channel link detected: add it on Job Sources to collect jobs, or paste a single post URL (/12345).";
    }
    if (cleaned.length === 2 && /^\d+$/.test(cleaned[1])) {
      return "Telegram post URL detected: ready to check eligibility.";
    }
  } catch {
    return null;
  }
  return null;
}

export function AnalyzePanel({
  analyzeUrl,
  onAnalyzeUrlChange,
  analyzeText,
  onAnalyzeTextChange,
  saveAndIndex,
  onSaveAndIndexChange,
  analyzing,
  analysisResult,
  streamStatus,
  streamSteps = [],
  streamError = null,
  onCancelStream,
  onSubmit,
  onInspectResult,
  onSaveResult,
  isResultSaved,
  isResultSaving,
}: {
  analyzeUrl: string;
  onAnalyzeUrlChange: (v: string) => void;
  analyzeText: string;
  onAnalyzeTextChange: (v: string) => void;
  saveAndIndex: boolean;
  onSaveAndIndexChange: (checked: boolean) => void;
  analyzing: boolean;
  analysisResult: UrlAnalysisResponse | null;
  streamStatus?: StreamRunStatus;
  streamSteps?: StreamStepItem[];
  streamError?: StreamErrorState | null;
  onCancelStream?: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onInspectResult: () => void;
  onSaveResult: () => void;
  isResultSaved: boolean;
  isResultSaving: boolean;
}) {
  const tgHint = classifyTelegramHint(analyzeUrl);

  const outcomeToken: StatusToken = !analysisResult?.assessment
    ? "NEEDS_CONFIRMATION"
    : analysisResult.assessment.eligibility?.outcome === "ELIGIBLE"
      ? "MATCHED"
      : analysisResult.assessment.eligibility?.outcome === "NOT_ELIGIBLE" ||
          !analysisResult.assessment.is_eligible
        ? "MISSING"
        : "NEEDS_CONFIRMATION";

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label
            htmlFor="inspector-analyze-url"
            className="block text-xs font-medium text-[var(--ink-secondary)]"
          >
            Public job URL or single Telegram post link
          </label>
          <input
            id="inspector-analyze-url"
            type="url"
            value={analyzeUrl}
            onChange={(e) => onAnalyzeUrlChange(e.target.value)}
            placeholder="https://careers.example.com/intern or https://t.me/freelance_ethio/108527"
            className="mt-1 min-h-[44px] sm:min-h-0 w-full rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-base sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          />
          {tgHint ? (
            <p className="mt-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)]">
              {tgHint}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="inspector-analyze-text"
            className="block text-xs font-medium text-[var(--ink-secondary)]"
          >
            Or paste posting text (LinkedIn, Telegram, portal)
          </label>
          <textarea
            id="inspector-analyze-text"
            rows={5}
            value={analyzeText}
            onChange={(e) => onAnalyzeTextChange(e.target.value)}
            placeholder="Paste job requirements and description here..."
            className="mt-1 w-full rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-base sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          />
        </div>

        <label className="flex min-h-[44px] sm:min-h-0 items-center gap-2 text-sm text-[var(--ink-secondary)]">
          <input
            type="checkbox"
            checked={saveAndIndex}
            onChange={(e) => onSaveAndIndexChange(e.target.checked)}
            className="h-4 w-4 rounded-[4px] border-[var(--border-strong)] accent-[var(--accent)]"
          />
          Save and index extracted posting
        </label>

        <div className="flex items-center gap-2">
          <Button
            type="submit"
            variant="secondary"
            disabled={analyzing || (!analyzeUrl.trim() && !analyzeText.trim())}
            className="min-h-[44px] sm:min-h-[36px] flex-1 text-sm sm:text-xs"
          >
            {analyzing ? "Analyzing live..." : "Check eligibility"}
          </Button>
          {analyzing && onCancelStream ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCancelStream}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Cancel
            </Button>
          ) : null}
        </div>
      </form>

      {(analyzing || streamSteps.length > 0) && streamStatus !== "idle" ? (
        <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
          <LiveSteps
            steps={
              streamSteps.length > 0
                ? streamSteps
                : [{ id: "fetch", label: "Starting analysis...", status: "running" }]
            }
            variant="timeline"
          />
        </div>
      ) : null}

      {streamError ? (
        <InlineStatus
          variant="error"
          title="Could not complete analysis"
          message={streamError.message}
        />
      ) : null}

      {analysisResult ? (
        <div className="border-t border-[var(--border)] pt-4 space-y-3">
          {!analysisResult.is_opportunity || !analysisResult.opportunity ? (
            <div className="rounded-[8px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] p-3 text-sm text-[var(--status-confirm-fg)]">
              <p className="font-semibold">No job posting detected</p>
              <p className="mt-1 text-xs leading-relaxed">{analysisResult.reason}</p>
            </div>
          ) : (
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge className="uppercase">{analysisResult.source_name}</Badge>
                  <StatusPill
                    token={inferTrustTier(analysisResult.source_name)}
                  />
                  {analysisResult.indexed ? (
                    <Badge tone="accent">Indexed</Badge>
                  ) : null}
                  {analysisResult.assessment ? (
                    <StatusPill token={outcomeToken} />
                  ) : null}
                </div>
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  {analysisResult.opportunity.title}
                </h3>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {analysisResult.opportunity.organization} ·{" "}
                  {analysisResult.opportunity.location || "Unspecified"}
                </p>
              </div>

              <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                {analysisResult.assessment?.verdict_summary ??
                  analysisResult.reason}
              </p>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="min-h-[44px] sm:min-h-[32px]"
                  onClick={onInspectResult}
                >
                  View full checks
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="min-h-[44px] sm:min-h-[32px]"
                  disabled={isResultSaved || isResultSaving}
                  onClick={onSaveResult}
                >
                  {isResultSaved
                    ? "Saved to pipeline"
                    : isResultSaving
                      ? "Saving..."
                      : "Save to pipeline"}
                </Button>
              </div>

              {analysisResult.assessment ? (
                <TraceViewer
                  trace={analysisResult.assessment.trace}
                  title="Verification trace"
                />
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
