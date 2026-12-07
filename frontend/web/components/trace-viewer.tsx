"use client";

import { useState } from "react";
import type { AgentExecutionTrace } from "@/lib/types/ai";

export function TraceViewer({
  trace,
  title = "Agent Tool Execution Trace",
}: {
  trace: AgentExecutionTrace;
  title?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <span>
          {title} ({trace.steps.length}{" "}
          {trace.steps.length === 1 ? "step" : "steps"})
        </span>
        <span className="text-[var(--accent)]">{open ? "Hide" : "Inspect"}</span>
      </button>

      {open ? (
        <div className="border-t border-[var(--border)] p-4 space-y-3">
          {trace.steps.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              No tool calls were needed for this response.
            </p>
          ) : (
            trace.steps.map((step) => (
              <div
                key={`${step.step_number}-${step.action}`}
                className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[var(--accent)]">
                    Step {step.step_number}: {step.action}
                  </span>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div>
                    <p className="font-medium text-[var(--ink-muted)]">Input</p>
                    <pre className="mt-1 overflow-x-auto rounded-[6px] bg-[var(--surface-muted)] p-2 font-mono text-[11px] text-[var(--ink)]">
                      {JSON.stringify(step.tool_input, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <p className="font-medium text-[var(--ink-muted)]">
                      Observation
                    </p>
                    <pre className="mt-1 overflow-x-auto rounded-[6px] bg-[var(--surface-muted)] p-2 font-mono text-[11px] text-[var(--ink)]">
                      {JSON.stringify(step.observation, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
