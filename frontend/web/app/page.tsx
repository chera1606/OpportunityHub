import { Suspense } from "react";
import Link from "next/link";
import { getServerCookieSession } from "@/lib/auth/session";
import { getNavPrimaryAction } from "@/lib/home-demo-data";
import { HomeThemeToggle } from "@/components/home/theme-toggle";
import { HomeMobileMenu } from "@/components/home/home-mobile-menu";
import { HeroVerdictDemo } from "@/components/home/hero-verdict-demo";
import { ScatterToList } from "@/components/home/scatter-to-list";
import { StickyStory } from "@/components/home/sticky-story";
import { HonestyComparison } from "@/components/home/honesty-comparison";
import { PipelineTimeline } from "@/components/home/pipeline-timeline";
import { FaqAccordion } from "@/components/home/faq-accordion";
import { HowItWorksJourney } from "@/components/home/how-it-works-journey";
import { ReadingProgressBar } from "@/components/home/page-chrome";

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "OpportunityHub",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  description:
    "Gathers scattered internships, scholarships, and graduate roles, checks eligibility against a student's real profile with sentence-level proof, and organizes applications in one pipeline.",
};

async function checkSignedIn(): Promise<boolean> {
  try {
    const session = await getServerCookieSession();
    return Boolean(session?.user);
  } catch {
    return false;
  }
}

function HeaderActionsFallback() {
  return (
    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
      <div className="hidden sm:inline-flex">
        <HomeThemeToggle />
      </div>
      <Link
        href="/login"
        className="hidden sm:inline-flex min-h-[36px] items-center whitespace-nowrap px-2 py-2 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
      >
        Sign in
      </Link>
      <Link
        href="/login"
        className="min-h-[44px] sm:min-h-[36px] inline-flex items-center whitespace-nowrap rounded-[8px] bg-[var(--accent)] px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors"
      >
        Get started
      </Link>
      <HomeMobileMenu
        isSignedIn={false}
        primaryHref="/login"
        primaryLabel="Get started"
      />
    </div>
  );
}

async function HeaderAuthActions() {
  const isSignedIn = await checkSignedIn();
  const primary = getNavPrimaryAction(isSignedIn);

  return (
    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
      <div className="hidden sm:inline-flex">
        <HomeThemeToggle />
      </div>
      {!isSignedIn ? (
        <Link
          href="/login"
          className="hidden sm:inline-flex min-h-[36px] items-center whitespace-nowrap px-2 py-2 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
        >
          Sign in
        </Link>
      ) : null}
      <Link
        href={primary.href}
        className="min-h-[44px] sm:min-h-[36px] inline-flex items-center whitespace-nowrap rounded-[8px] bg-[var(--accent)] px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors"
      >
        {primary.label}
      </Link>
      <HomeMobileMenu
        isSignedIn={isSignedIn}
        primaryHref={primary.href}
        primaryLabel={primary.label}
      />
    </div>
  );
}

async function AuthAwareProfileCta({ label }: { label: string }) {
  const isSignedIn = await checkSignedIn();
  return (
    <Link
      href={isSignedIn ? "/profile" : "/login"}
      className="h-[52px] inline-flex items-center justify-center rounded-[8px] bg-[var(--accent)] px-6 text-sm font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors"
    >
      {label}
    </Link>
  );
}

function StaticProfileCta({ label }: { label: string }) {
  return (
    <Link
      href="/login"
      className="h-[52px] inline-flex items-center justify-center rounded-[8px] bg-[var(--accent)] px-6 text-sm font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors"
    >
      {label}
    </Link>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)] overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />

      <ReadingProgressBar />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[8px] focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--accent-fg)]"
      >
        Skip to main content
      </a>

      {/* 1. Navigation (64px sticky solid paper bar) */}
      <header className="sticky top-0 z-40 h-16 border-b border-[var(--border)] bg-[var(--canvas)]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 h-full flex items-center justify-between gap-3 sm:gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[var(--ink)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--accent)] text-xs font-bold text-[var(--accent-fg)]">
              OH
            </span>
            <span>OpportunityHub</span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm text-[var(--ink-secondary)]"
          >
            <a href="#how-it-works" className="hover:text-[var(--ink)]">
              How it works
            </a>
            <a href="#features" className="hover:text-[var(--ink)]">
              Features
            </a>
            <a href="#faq" className="hover:text-[var(--ink)]">
              FAQ
            </a>
          </nav>

          <Suspense fallback={<HeaderActionsFallback />}>
            <HeaderAuthActions />
          </Suspense>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {/* 2. Hero */}
        <section className="relative border-b border-[var(--border)] overflow-hidden">
          {/* Faint rule-line texture in hero background only */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--grid-hairline) 1px, transparent 1px), linear-gradient(to bottom, var(--grid-hairline) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />

          <div className="relative max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-12 sm:py-[72px] md:py-[96px] xl:py-[128px] lg:min-h-[calc(100svh-64px)] flex items-center">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-start w-full">
              {/* Left: Columns 1-5 */}
              <div className="lg:col-span-5 space-y-6 lg:pt-8">
                <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
                  FOR STUDENTS AND RECENT GRADUATES
                </p>

                <h1 className="max-w-[16ch] font-serif-display text-[clamp(44px,5.4vw,76px)] leading-[0.98] tracking-[-0.03em] text-[var(--ink)] text-balance">
                  Know if you&apos;re eligible before you apply.
                </h1>

                <p className="max-w-[54ch] text-[18px] leading-[28px] md:text-[20px] md:leading-[30px] text-[var(--ink-secondary)]">
                  OpportunityHub gathers internships, scholarships and
                  fellowships from job sites, Telegram and email, checks the
                  fine print against your profile, and shows the exact sentence
                  behind every answer.
                </p>

                <div className="flex flex-wrap items-center gap-6 pt-2">
                  <Suspense
                    fallback={<StaticProfileCta label="Build my profile" />}
                  >
                    <AuthAwareProfileCta label="Build my profile" />
                  </Suspense>
                  <a
                    href="#how-it-works"
                    className="min-h-[44px] inline-flex items-center text-sm font-medium text-[var(--ink)] underline underline-offset-4 hover:text-[var(--accent)] transition-colors duration-150"
                  >
                    See how it works
                  </a>
                </div>

                <p className="font-mono text-[12px] text-[var(--ink-muted)]">
                  You stay in control. Nothing is sent without you.
                </p>
              </div>

              {/* Right: Columns 6-12 bleeding 40px past right container edge */}
              <div className="lg:col-start-6 lg:col-span-7 lg:-mr-10 w-full">
                <HeroVerdictDemo />
              </div>
            </div>
          </div>
        </section>

        {/* 3. Scatter to one list */}
        <section className="border-b border-[var(--border)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-12 sm:py-[72px] md:py-[96px] xl:py-[128px] space-y-10 sm:space-y-12">
            <div className="max-w-[62ch] space-y-4">
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
                THE PROBLEM
              </p>
              <h2 className="max-w-[22ch] font-serif-display text-[clamp(32px,4vw,52px)] leading-[1.05] tracking-[-0.02em] text-[var(--ink)]">
                Good opportunities are scattered. Deadlines are buried.
              </h2>
              <p className="text-base leading-[26px] md:text-[18px] md:leading-[28px] text-[var(--ink-secondary)]">
                A post on Telegram, a link on LinkedIn, an email from a
                professor, a page on a company site. You are expected to read
                all of it, remember it and guess whether you qualify.
              </p>
            </div>

            <ScatterToList />
          </div>
        </section>

        {/* 4. How it works (3-column horizontal strip with hairline rule) */}
        <section
          id="how-it-works"
          className="scroll-mt-20 border-b border-[var(--border)]"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-12 sm:py-[72px] md:py-[96px] xl:py-[128px] space-y-10 sm:space-y-12">
            <div className="space-y-4">
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
                HOW IT WORKS
              </p>
              <h2 className="max-w-[22ch] font-serif-display text-[clamp(32px,4vw,52px)] leading-[1.05] tracking-[-0.02em] text-[var(--ink)]">
                Three steps from messy post to clear answer.
              </h2>
            </div>

            <HowItWorksJourney />
          </div>
        </section>

        {/* 5. Sticky storytelling */}
        <section
          id="features"
          className="scroll-mt-20 border-b border-[var(--border)]"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-12 sm:py-[72px] md:py-[96px] xl:py-[128px] space-y-10 sm:space-y-12">
            <div className="space-y-4">
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
                FEATURES
              </p>
              <h2 className="max-w-[22ch] font-serif-display text-[clamp(32px,4vw,52px)] leading-[1.05] tracking-[-0.02em] text-[var(--ink)]">
                Built to show proof, not guesses.
              </h2>
            </div>

            <StickyStory />
          </div>
        </section>

        {/* 6. Honesty comparison */}
        <section className="border-b border-[var(--border)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-12 sm:py-[72px] md:py-[96px] xl:py-[128px] space-y-10 sm:space-y-12">
            <div className="max-w-[62ch] space-y-4">
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
                OUR HONESTY RULE
              </p>
              <h2 className="max-w-[22ch] font-serif-display text-[clamp(32px,4vw,52px)] leading-[1.05] tracking-[-0.02em] text-[var(--ink)]">
                We never invent your experience.
              </h2>
              <p className="text-base leading-[26px] md:text-[18px] md:leading-[28px] text-[var(--ink-secondary)]">
                Many AI tools make up skills to fit a job. We only use what you
                have told us and confirmed. And we never apply for you.
              </p>
            </div>

            <HonestyComparison />
          </div>
        </section>

        {/* 7. Pipeline moment */}
        <section className="border-b border-[var(--border)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-12 sm:py-[72px] md:py-[96px] xl:py-[128px] space-y-10 sm:space-y-12">
            <div className="max-w-[62ch] space-y-4">
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
                PIPELINE
              </p>
              <h2 className="max-w-[22ch] font-serif-display text-[clamp(32px,4vw,52px)] leading-[1.05] tracking-[-0.02em] text-[var(--ink)]">
                Never wonder where you applied.
              </h2>
              <p className="text-base leading-[26px] md:text-[18px] md:leading-[28px] text-[var(--ink-secondary)]">
                Saved, ready, submitted, interview. Your whole search, in order.
              </p>
            </div>

            <PipelineTimeline />
          </div>
        </section>

        {/* 8. FAQ */}
        <section
          id="faq"
          className="scroll-mt-20 border-b border-[var(--border)]"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-12 sm:py-[72px] md:py-[96px] xl:py-[128px] space-y-10 sm:space-y-12">
            <div className="space-y-4">
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
                FAQ
              </p>
              <h2 className="max-w-[22ch] font-serif-display text-[clamp(32px,4vw,52px)] leading-[1.05] tracking-[-0.02em] text-[var(--ink)]">
                Questions and plain answers.
              </h2>
            </div>

            <FaqAccordion />
          </div>
        </section>

        {/* 9. Final CTA (typographic moment echoing hero paper texture) */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--grid-hairline) 1px, transparent 1px), linear-gradient(to bottom, var(--grid-hairline) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />
          <div className="relative max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-16 sm:py-[96px] md:py-[128px] xl:py-[144px] text-center space-y-6 sm:space-y-8">
            <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
              READY WHEN YOU ARE
            </p>
            <h2 className="mx-auto max-w-[16ch] font-serif-display text-[clamp(40px,5.5vw,72px)] leading-[1.0] tracking-[-0.03em] text-[var(--ink)] text-balance">
              Start with your profile.
            </h2>
            <div className="pt-2">
              <Suspense
                fallback={<StaticProfileCta label="Build my profile" />}
              >
                <AuthAwareProfileCta label="Build my profile" />
              </Suspense>
            </div>
            <p className="font-mono text-xs text-[var(--ink-muted)]">
              You stay in control. Nothing is sent without you.
            </p>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-10 sm:py-12 flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div className="space-y-2">
            <Link
              href="/"
              className="inline-flex items-center gap-3 text-[var(--ink)]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] bg-[var(--accent)] text-xs font-bold text-[var(--accent-fg)]">
                OH
              </span>
              <span className="font-serif-display text-2xl sm:text-3xl tracking-tight">
                OpportunityHub
              </span>
            </Link>
            <p className="text-xs text-[var(--ink-muted)]">
              Field notes for student opportunities · English &amp; Amharic
              (Ethiopic script supported)
            </p>
          </div>

          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[var(--ink-secondary)]"
          >
            <Link href="/dashboard" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-[var(--ink)]">
              Discover
            </Link>
            <Link href="/pipeline" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-[var(--ink)]">
              Pipeline
            </Link>
            <Link href="/sources" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-[var(--ink)]">
              Sources
            </Link>
            <Link href="/profile" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-[var(--ink)]">
              Profile
            </Link>
            <Link href="/privacy" className="min-h-[44px] sm:min-h-0 inline-flex items-center hover:text-[var(--ink)]">
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
