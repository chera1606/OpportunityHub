import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Use",
  description:
    "Terms of use for the OpportunityHub student opportunity workspace.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)]">
      <header className="border-b border-[var(--border)] bg-[var(--canvas)]">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 xl:px-12 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[var(--ink)]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--accent)] text-xs font-bold text-[var(--accent-fg)]">
              OH
            </span>
            <span>OpportunityHub</span>
          </Link>
          <Link
            href="/login"
            className="text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
          >
            Back to sign in
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-[720px] mx-auto w-full px-5 md:px-8 py-16 space-y-8">
        <div className="space-y-2 border-b border-[var(--border)] pb-6">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
            TERMS OF USE
          </p>
          <h1 className="font-serif-display text-4xl tracking-[-0.02em] text-[var(--ink)]">
            Plain terms for using OpportunityHub.
          </h1>
        </div>

        <div className="space-y-6 text-base leading-[28px] text-[var(--ink-secondary)]">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              1. Decision support, not guaranteed placement
            </h2>
            <p>
              OpportunityHub helps you organize postings and verify eligibility
              against your profile. You are responsible for reviewing final
              application requirements on the employer or scholarship site.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              2. Accurate profile details
            </h2>
            <p>
              Only confirm facts and documents that belong to you. OpportunityHub
              does not submit applications on your behalf.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
