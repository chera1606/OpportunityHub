"use client";

import { useState, type ReactNode } from "react";
import type { AgentExecutionTrace } from "@/lib/types/ai";
import { describeToolPlain } from "@/components/chat/chat-helpers";

function renderInlineBold(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--ink)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listBuffer: string[] = [];

  function flushList(keyBase: string) {
    if (listBuffer.length === 0) return;
    blocks.push(
      <ul key={keyBase} className="list-disc pl-5 space-y-1">
        {listBuffer.map((item, idx) => (
          <li key={idx}>{renderInlineBold(item)}</li>
        ))}
      </ul>
    );
    listBuffer = [];
  }

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (/^[-*•]\s+/.test(trimmed)) {
      listBuffer.push(trimmed.replace(/^[-*•]\s+/, ""));
      return;
    }
    flushList(`list-${idx}`);
    if (!trimmed) {
      blocks.push(<div key={`sp-${idx}`} className="h-2" />);
    } else {
      blocks.push(<p key={`p-${idx}`}>{renderInlineBold(rawLine)}</p>);
    }
  });
  flushList("list-end");

  return <div className="space-y-1 text-sm leading-relaxed">{blocks}</div>;
}

export function ChatMessageItem({
  role,
  content,
  timestamp,
  trace,
  onCopy,
}: {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  trace?: AgentExecutionTrace;
  onCopy: (text: string) => void;
}) {
  const [showHow, setShowHow] = useState(false);
  const [showRaw, setShowRaw] = useState(false);

  return (
    <div className={role === "user" ? "flex justify-end" : "space-y-1.5"}>
      <div
        className={`group rounded-[8px] px-4 py-3 text-sm break-words ${
          role === "user"
            ? "max-w-[85%] border border-[var(--status-matched-border)] bg-[var(--accent-soft)] text-[var(--ink)]"
            : "w-full min-w-0 border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]"
        }`}
      >
        {role === "assistant" ? (
          <SimpleMarkdown content={content} />
        ) : (
          <p className="whitespace-pre-wrap leading-relaxed">{content}</p>
        )}

        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
          <span className="tabular-mono">{timestamp}</span>
          {role === "assistant" ? (
            <button
              type="button"
              onClick={() => onCopy(content)}
              className="rounded-[6px] px-1.5 py-0.5 font-medium hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              Copy
            </button>
          ) : null}
        </div>
      </div>

      {role === "assistant" && trace && trace.steps.length > 0 ? (
        <div className="pl-1">
          <button
            type="button"
            aria-expanded={showHow}
            onClick={() => setShowHow((prev) => !prev)}
            className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px] px-1 py-0.5"
          >
            {showHow
              ? `▾ How I got this (${trace.steps.length})`
              : `▸ How I got this (${trace.steps.length})`}
          </button>

          {showHow ? (
            <div className="mt-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs space-y-2">
              <ul className="list-disc pl-4 space-y-1 text-[var(--ink-secondary)]">
                {trace.steps.map((step) => (
                  <li key={step.step_number}>{describeToolPlain(step.action)}</li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => setShowRaw((prev) => !prev)}
                className="text-[11px] font-medium text-[var(--accent)] underline underline-offset-2"
              >
                {showRaw ? "Hide details" : "Details (raw tool output)"}
              </button>

              {showRaw ? (
                <pre className="overflow-x-auto rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-2.5 tabular-mono text-[11px] text-[var(--ink-secondary)]">
                  {JSON.stringify(trace.steps, null, 2)}
                </pre>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
