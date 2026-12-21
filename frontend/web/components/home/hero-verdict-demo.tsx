const LENS_CHIPS = [
  "Data Analyst Trainee — Kebra",
  "Fellowship Cohort 2027",
  "Backend Intern — Nimbus",
  "Teaching Assistant — regional",
  "UX Research Intern",
  "Grant Writer — NGO",
  "Data Analyst — Kebra",
  "Product Intern",
  "Research Fellow",
  "Cloud Intern — remote",
];

const CHIP_POSITIONS = [
  "ohv-c1",
  "ohv-c2",
  "ohv-c3",
  "ohv-c4",
  "ohv-c5",
  "ohv-c6",
  "ohv-c7",
  "ohv-c8",
  "ohv-c9",
  "ohv-c10",
];

export function HeroVerdictDemo() {
  return (
    <div className="ohv-art flex flex-col items-center">
      <div className="ohv-lens-stage" aria-hidden="true">
        {LENS_CHIPS.map((chip, i) => (
          <span key={chip} className={`ohv-chip ${CHIP_POSITIONS[i]}`}>
            {chip}
          </span>
        ))}
        <div className="ohv-lens">
          <div className="ohv-lens-handle" />
          <div className="ohv-lens-in">
            <span className="inline-flex items-center rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2.5 py-1 font-mono text-[9px] font-bold tracking-[0.08em] text-[var(--status-matched-fg)]">
              ELIGIBLE
            </span>
            <div className="mt-2.5 font-serif-display text-[30px] leading-none tracking-[-0.01em] text-[var(--ink)]">
              4 of 5{" "}
              <small className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-muted)]">
                requirements met
              </small>
            </div>
            <div className="mx-auto mt-3 max-w-[240px] rounded-[7px] border border-[var(--border)] bg-[var(--canvas)]/75 px-2.5 py-2 font-mono text-[9.5px] leading-relaxed text-[var(--ink-muted)]">
              &ldquo;Must be enrolled in a degree program&rdquo; —{" "}
              <b className="text-[var(--accent)]">matches your profile</b>
            </div>
            <div className="mt-2 font-mono text-[8.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              cv-final.pdf · posting.txt
            </div>
          </div>
        </div>
      </div>
      <div className="ohv-fig">fig. 01 — one posting, inspected</div>
      <div className="sr-only">
        Sample verdict: a job posting inspected through a magnifying lens.
        Result: Eligible — 4 of 5 requirements met, with quoted evidence from
        the posting and the candidate&apos;s confirmed profile.
      </div>
    </div>
  );
}
