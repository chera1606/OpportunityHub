import Link from "next/link";

const highlights = [
  {
    title: "Live Opportunity Feeds",
    description:
      "Pulls postings from Remotive, Arbeitnow, The Muse, RemoteOK, and your custom Telegram or RSS links.",
  },
  {
    title: "Verifiable Eligibility Checks",
    description:
      "Checks deadlines and hard requirements against your real profile, separating verified fits from questions to confirm.",
  },
  {
    title: "Career Advisor Chat",
    description:
      "Ask follow-up questions about roles, fit gaps, and application timing with transparent tool steps.",
  },
  {
    title: "Personal Application Launchpad",
    description:
      "Track saved opportunities from Discovered to Ready to Submitted with tailored drafts and checklists.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)] overflow-x-clip">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm sm:text-base font-semibold tracking-tight text-[var(--ink)] shrink-0">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--accent)] text-xs font-bold text-[var(--accent-fg)]">
              OH
            </span>
            OpportunityHub
          </span>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/login"
              className="whitespace-nowrap rounded-[8px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
            >
              Sign In
            </Link>
            <Link
              href="/dashboard"
              className="whitespace-nowrap rounded-[8px] bg-[var(--accent)] px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              Open Workspace
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
            Student Opportunity Workspace
          </p>
          <h1 className="mt-3 font-serif-display text-3xl sm:text-5xl font-semibold tracking-tight text-[var(--ink)]">
            Discover opportunities verified against your real profile.
          </h1>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-[var(--ink-secondary)]">
            OpportunityHub pairs semantic job discovery and deterministic deadline
            checks with an interactive career advisor and personal application
            launchpad.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="rounded-[8px] bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
            >
              Get Started
            </Link>
            <Link
              href="/dashboard"
              className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
            >
              Go to Discover
            </Link>
          </div>
        </div>

        <div className="mt-12 sm:mt-14 grid gap-4 sm:grid-cols-2">
          {highlights.map((item) => (
            <div
              key={item.title}
              className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
            >
              <h2 className="text-base font-semibold text-[var(--ink)]">
                {item.title}
              </h2>
              <p className="mt-2 text-sm text-[var(--ink-secondary)]">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
