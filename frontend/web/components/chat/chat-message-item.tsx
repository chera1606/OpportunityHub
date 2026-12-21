"use client";

import Link from "next/link";
import { useState } from "react";
import type { StreamStepItem, StreamToolItem } from "@/hooks/use-event-stream";
import type { AgentExecutionTrace } from "@/lib/types/ai";
import type { Citation } from "@/lib/types/stream";
import { describeToolPlain } from "@/components/chat/chat-helpers";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import { Badge } from "@/components/ui/badge";
import { LiveSteps } from "@/components/ui/live-steps";
import { sanitizeMarkdownUrl } from "@/components/chat/markdown-renderer";

function buildLegacyStepsFromTrace(trace?: AgentExecutionTrace): StreamStepItem[] {
  if (!trace || trace.steps.length === 0) return [];
  return trace.steps.map((s) => ({
    id: `trace-${s.step_number}`,
    label: describeToolPlain(s.action),
    status: "done",
  }));
}

function buildLegacyToolsFromTrace(trace?: AgentExecutionTrace): StreamToolItem[] {
  if (!trace || trace.steps.length === 0) return [];
  return trace.steps.map((s) => ({
    id: `tool-${s.step_number}`,
    name: s.action,
    summary: describeToolPlain(s.action),
    status: "done",
  }));
}

export function ChatMessageItem({
  role,
  content,
  timestamp,
  status = "complete",
  steps,
  tools,
  citations = [],
  suggestions = [],
  trace,
  savedOpportunityIds,
  savingCitationKey,
  onCopy,
  onRegenerate,
  onSaveCitation,
  onSelectSuggestion,
}: {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  status?: "streaming" | "complete" | "stopped" | "error";
  steps?: StreamStepItem[];
  tools?: StreamToolItem[];
  citations?: Citation[];
  suggestions?: string[];
  trace?: AgentExecutionTrace;
  savedOpportunityIds?: Set<string>;
  savingCitationKey?: string | null;
  onCopy: (text: string) => void;
  onRegenerate?: () => void;
  onSaveCitation?: (citation: Citation) => void;
  onSelectSuggestion?: (prompt: string) => void;
}) {
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);

  if (role === "user") {
    return (
      <div className="flex justify-end min-w-0">
        <div className="group max-w-[80%] sm:max-w-[70%] min-w-0 rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink)] wrap-anywhere">
          <p className="whitespace-pre-wrap leading-[1.6] text-pretty">{content}</p>
          <div className="mt-2 flex justify-end text-[10px] tabular-mono text-[var(--ink-muted)]">
            {timestamp}
          </div>
        </div>
      </div>
    );
  }

  const isStreaming = status === "streaming";
  const resolvedSteps =
    steps && steps.length > 0 ? steps : buildLegacyStepsFromTrace(trace);
  const resolvedTools =
    tools && tools.length > 0 ? tools : buildLegacyToolsFromTrace(trace);
  const hasAnswerStarted = content.trim().length > 0;
  const showWorkingShimmer = isStreaming && !hasAnswerStarted && resolvedSteps.length === 0;
  const toolCount = resolvedTools.length || resolvedSteps.length;
  const citationCount = citations.length;
  const showRibbon =
    hasAnswerStarted || resolvedSteps.length > 0 || resolvedTools.length > 0 || citationCount > 0;
  const ribbonLabel = isStreaming
    ? "Streaming"
    : status === "stopped"
      ? "Stopped"
      : status === "error"
        ? "Partial"
        : "Ready";
  const ribbonTone =
    status === "error" ? "text-[var(--status-missing-fg)]" : "text-[var(--accent)]";

  return (
    <article className="group w-full min-w-0 space-y-3">
      {/* Consistent Author / Avatar Rhythm */}
      <div className="flex items-center gap-2 text-xs">
        <span
          aria-hidden="true"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[var(--status-matched-border)] bg-[var(--accent-soft)] font-serif-display text-[11px] font-semibold text-[var(--accent)]"
        >
          OH
        </span>
        <span className="font-semibold text-[var(--ink)]">Career Advisor</span>
        <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
          {timestamp}
        </span>
        {status === "stopped" ? <Badge tone="dashed">Stopped</Badge> : null}
        {status === "error" ? <Badge>Partial</Badge> : null}
      </div>

      {showRibbon ? (
        <div
          aria-hidden="true"
          className="flex items-center gap-2 overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
        >
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Prompt
          </span>
          <span className="h-px flex-1 bg-[var(--border-strong)]" />
          <span className="tabular-mono text-[10px] text-[var(--ink-secondary)]">
            {toolCount} tools
          </span>
          <span className="h-px flex-1 bg-[var(--border-strong)]" />
          <span className="tabular-mono text-[10px] text-[var(--ink-secondary)]">
            {citationCount} citations
          </span>
          <span className="h-px flex-1 bg-[var(--border-strong)]" />
          <span className={`text-[10px] font-bold ${ribbonTone}`}>{ribbonLabel}</span>
        </div>
      ) : null}

      {/* Live / Collapsible Tool & Agent Steps */}
      {resolvedSteps.length > 0 ? (
        <LiveSteps
          steps={resolvedSteps}
          tools={resolvedTools}
          rawDetails={trace?.steps}
          isRunning={isStreaming}
          hasAnswerStarted={hasAnswerStarted}
          variant="disclosure"
        />
      ) : null}

      {/* Calm neutral Working shimmer before first event/token (<100ms instant row) */}
      {showWorkingShimmer ? (
        <div className="space-y-2 py-1" aria-label="Working on your request">
          <div className="h-3 w-36 rounded-[6px] bg-[var(--surface-subtle)] motion-safe:animate-pulse" />
          <div className="h-3 w-64 max-w-full rounded-[6px] bg-[var(--surface-muted)] motion-safe:animate-pulse" />
        </div>
      ) : null}

      {/* Answer Prose (unbubbled editorial readability) */}
      {hasAnswerStarted ? (
        <div className="min-w-0 wrap-anywhere">
          <MarkdownRenderer content={content} isStreaming={isStreaming} />
        </div>
      ) : null}

      {/* Grounded Inline Opportunity Cards (compact dashboard card style) */}
      {citations.length > 0 && !isStreaming ? (
        <div
          aria-label="Referenced opportunities"
          className="grid gap-3 pt-2 sm:grid-cols-2"
        >
          {citations.slice(0, 4).map((c) => {
            const cKey = `${(c.organization ?? "").toLowerCase()}::${c.title.toLowerCase()}`;
            const isSaved =
              Boolean(c.opportunityId && savedOpportunityIds?.has(c.opportunityId)) ||
              Boolean(savedOpportunityIds?.has(cKey));
            const safeUrl = sanitizeMarkdownUrl(c.sourceUrl);
            const inspectHref = c.opportunityId
              ? `/dashboard?selected=${encodeURIComponent(c.opportunityId)}`
              : "/dashboard";
            const orgWords = (c.organization ?? "OP").trim().split(/\s+/).filter(Boolean);
            const monogram =
              orgWords.length > 1
                ? `${orgWords[0][0] ?? ""}${orgWords[1][0] ?? ""}`.toUpperCase()
                : (orgWords[0] ?? "OP").slice(0, 2).toUpperCase();

            return (
              <div
                key={cKey}
                className="flex min-w-0 flex-col justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3 text-xs transition-colors duration-150 hover:border-[var(--border-strong)]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] font-mono text-[10px] font-semibold text-[var(--ink-secondary)]"
                  >
                    {monogram}
                  </span>
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[var(--ink)] leading-snug line-clamp-2 text-balance wrap-anywhere">
                        {c.title}
                      </p>
                      {c.sourceName ? (
                        <Badge className="uppercase shrink-0">{c.sourceName}</Badge>
                      ) : null}
                    </div>
                    {c.organization ? (
                      <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                        {c.organization}
                      </p>
                    ) : null}
                    {c.snippet ? (
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                        {c.snippet}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                  <div className="flex items-center gap-3">
                    <Link
                      href={inspectHref}
                      className="min-h-[44px] sm:min-h-[32px] inline-flex items-center font-medium text-[var(--accent)] hover:underline"
                    >
                      Open in Discover →
                    </Link>
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] sm:min-h-[32px] inline-flex items-center text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      >
                        Post ↗
                      </a>
                    ) : null}
                  </div>

                  {onSaveCitation ? (
                    <button
                      type="button"
                      disabled={isSaved || savingCitationKey === cKey}
                      onClick={() => onSaveCitation(c)}
                      className={`min-h-[44px] sm:min-h-[32px] rounded-[6px] border px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                        isSaved
                          ? "border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] text-[var(--status-matched-fg)]"
                          : "border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {isSaved
                        ? "Saved"
                        : savingCitationKey === cKey
                          ? "Saving..."
                          : "Save"}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Follow-up Suggestion Chips */}
      {suggestions.length > 0 && !isStreaming && onSelectSuggestion ? (
        <div
          aria-label="Suggested follow-ups"
          className="flex flex-col gap-2 pt-1"
        >
          {suggestions.slice(0, 3).map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSelectSuggestion(prompt)}
              className="min-h-[44px] w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-left text-[13px] font-medium leading-snug text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink)] wrap-anywhere focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {prompt}
            </button>
          ))}
        </div>
      ) : null}

      {/* Touch & Keyboard Reachable Action Strip */}
      {!isStreaming && hasAnswerStarted ? (
        <div className="flex flex-wrap items-center gap-1 pt-1 text-[11px] text-[var(--ink-muted)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150">
          <button
            type="button"
            onClick={() => onCopy(content)}
            className="min-h-[44px] sm:min-h-[32px] rounded-[6px] px-2.5 py-1 font-medium hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Copy
          </button>
          {onRegenerate ? (
            <button
              type="button"
              onClick={onRegenerate}
              className="min-h-[44px] sm:min-h-[32px] rounded-[6px] px-2.5 py-1 font-medium hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              Regenerate
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Helpful response"
            aria-pressed={feedback === "up"}
            onClick={() => setFeedback((f) => (f === "up" ? null : "up"))}
            className={`min-h-[44px] sm:min-h-[32px] rounded-[6px] px-2.5 py-1 font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              feedback === "up"
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            }`}
          >
            Good
          </button>
          <button
            type="button"
            aria-label="Unhelpful response"
            aria-pressed={feedback === "down"}
            onClick={() => setFeedback((f) => (f === "down" ? null : "down"))}
            className={`min-h-[44px] sm:min-h-[32px] rounded-[6px] px-2.5 py-1 font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              feedback === "down"
                ? "bg-[var(--status-missing-bg)] text-[var(--status-missing-fg)]"
                : "hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            }`}
          >
            Bad
          </button>
        </div>
      ) : null}
    </article>
  );
}
