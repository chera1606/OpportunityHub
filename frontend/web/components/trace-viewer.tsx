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
    <div className="rounded-xl border border-slate-200 bg-slate-50">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-700 hover:bg-slate-100 rounded-xl"
      >
        <span>
          {title} ({trace.steps.length} {trace.steps.length === 1 ? "step" : "steps"})
        </span>
        <span className="text-indigo-600">{open ? "Hide" : "Inspect"}</span>
      </button>

      {open ? (
        <div className="border-t border-slate-200 p-4 space-y-3">
          {trace.steps.length === 0 ? (
            <p className="text-xs text-slate-500">
              No tool calls were needed for this response.
            </p>
          ) : (
            trace.steps.map((step) => (
              <div
                key={`${step.step_number}-${step.action}`}
                className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-indigo-700">
                    Step {step.step_number}: {step.action}
                  </span>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div>
                    <p className="font-medium text-slate-500">Input</p>
                    <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2 font-mono text-[11px] text-slate-800">
                      {JSON.stringify(step.tool_input, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <p className="font-medium text-slate-500">Observation</p>
                    <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2 font-mono text-[11px] text-slate-800">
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
