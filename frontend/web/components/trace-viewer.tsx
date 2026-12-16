"use client";

import { useState } from "react";
import type { AgentExecutionTrace } from "@/lib/types/ai";
import { describeToolPlain } from "@/components/chat/chat-helpers";

export function TraceViewer({
  trace,
  title = "Sources checked",
}: {
  trace: AgentExecutionTrace;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const [showRaw, setShowRaw] = useState(false);

  return (
    <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <span>
          {title} ({trace.steps.length}{" "}
          {trace.steps.length === 1 ? "check" : "checks"})
        </span>
        <span className="text-[var(--accent)]">{open ? "Hide" : "View"}</span>
      </button>

      {open ? (
        <div className="border-t border-[var(--border)] p-4 space-y-3">
          {trace.steps.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              Answered directly from your current conversation context.
            </p>
          ) : (
            <>
              <ul className="space-y-2">
                {trace.steps.map((step) => (
                  <li
                    key={`${step.step_number}-${step.action}`}
                    className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-3 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[var(--ink)]">
                        {step.step_number}. {describeToolPlain(step.action)}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                        {step.action}
                      </span>
                    </div>

                    {showRaw ? (
                      <div className="grid gap-2 sm:grid-cols-2 pt-1 border-t border-[var(--border)]">
                        <div>
                          <p className="font-medium text-[var(--ink-muted)]">Input</p>
                          <pre className="mt-1 overflow-x-auto rounded-[6px] bg-[var(--surface-muted)] p-2 font-mono text-[11px] text-[var(--ink)]">
                            {JSON.stringify(step.tool_input, null, 2)}
                          </pre>
                        </div>
                        <div>
                          <p className="font-medium text-[var(--ink-muted)]">
                            Result
                          </p>
                          <pre className="mt-1 overflow-x-auto rounded-[6px] bg-[var(--surface-muted)] p-2 font-mono text-[11px] text-[var(--ink)]">
                            {JSON.stringify(step.observation, null, 2)}
                          </pre>
                        </div>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowRaw((prev) => !prev)}
                  className="text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] underline underline-offset-2"
                >
                  {showRaw ? "Hide technical details" : "Show technical details"}
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
