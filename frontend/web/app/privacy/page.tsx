import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy & Data",
  description:
    "How OpportunityHub handles your profile, uploaded CV documents, and application notes.",
};

export default function PrivacyPage() {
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
            href="/"
            className="text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-[720px] mx-auto w-full px-5 md:px-8 py-16 space-y-8">
        <div className="space-y-2 border-b border-[var(--border)] pb-6">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
            PRIVACY &amp; DATA
          </p>
          <h1 className="font-serif-display text-4xl tracking-[-0.02em] text-[var(--ink)]">
            How your profile and CV are handled.
          </h1>
        </div>

        <div className="space-y-6 text-base leading-[28px] text-[var(--ink-secondary)]">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              1. Private account storage
            </h2>
            <p>
              Your profile details, uploaded PDF or DOCX documents, saved
              opportunities, and chat history are scoped to your authenticated
              account.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              2. You confirm extracted facts
            </h2>
            <p>
              When you upload a CV, extracted skills and dates are presented as
              suggestions. You review, edit, confirm, or reject each item
              before it is used for eligibility checks.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              3. Nothing is sent without you
            </h2>
            <p>
              OpportunityHub never submits applications, emails, or external
              forms on your behalf.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
