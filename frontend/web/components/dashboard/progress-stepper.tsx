"use client";

export type StepperPhase =
  | "idle"
  | "expanding"
  | "scanning"
  | "checking"
  | "done";

const STEPS: Array<{ key: Exclude<StepperPhase, "idle">; label: string }> = [
  { key: "expanding", label: "Expanding skills" },
  { key: "scanning", label: "Scanning sources" },
  { key: "checking", label: "Checking eligibility" },
  { key: "done", label: "Done" },
];

export function ProgressStepper({
  phase,
  detail,
}: {
  phase: StepperPhase;
  detail?: string;
}) {
  if (phase === "idle") return null;

  const activeIdx = STEPS.findIndex((s) => s.key === phase);

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 space-y-2"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {STEPS.map((step, idx) => {
          const completed = idx < activeIdx || phase === "done";
          const current = idx === activeIdx && phase !== "done";
          return (
            <div key={step.key} className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-[6px] px-2 py-0.5 font-medium ${
                  completed
                    ? "text-[var(--status-matched-fg)] bg-[var(--status-matched-bg)] border border-[var(--status-matched-border)]"
                    : current
                      ? "text-[var(--ink)] bg-[var(--surface)] border border-[var(--accent)]"
                      : "text-[var(--ink-muted)]"
                }`}
              >
                {current ? (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-pulse"
                  />
                ) : null}
                <span>{step.label}</span>
              </span>
              {idx < STEPS.length - 1 ? (
                <span aria-hidden="true" className="text-[var(--ink-muted)]">
                  ›
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      {detail ? (
        <p className="text-[11px] text-[var(--ink-secondary)]">{detail}</p>
      ) : null}
    </div>
  );
}
