import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { getServerCookieSession } from "@/lib/auth/session";
import { getNavPrimaryAction } from "@/lib/home-demo-data";
import { HomeThemeToggle } from "@/components/home/theme-toggle";
import { HomeMobileMenu } from "@/components/home/home-mobile-menu";
import { HeroVerdictDemo } from "@/components/home/hero-verdict-demo";
import { ScatterToList } from "@/components/home/scatter-to-list";
import { StickyStory } from "@/components/home/sticky-story";
import { HonestyComparison } from "@/components/home/honesty-comparison";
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

async function AuthAwareProfileCta({
  label,
  onDark = false,
}: {
  label: string;
  onDark?: boolean;
}) {
  const isSignedIn = await checkSignedIn();
  return (
    <Link
      href={isSignedIn ? "/dashboard" : "/login"}
      className={`h-[52px] inline-flex items-center justify-center rounded-[8px] px-7 text-[15px] font-semibold transition-colors ${
        onDark
          ? "bg-[var(--ink-panel-fg)] text-[var(--ink-panel)] hover:bg-white"
          : "bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
      }`}
    >
      {label} →
    </Link>
  );
}

function StaticProfileCta({
  label,
  onDark = false,
}: {
  label: string;
  onDark?: boolean;
}) {
  return (
    <Link
      href="/login"
      className={`h-[52px] inline-flex items-center justify-center rounded-[8px] px-7 text-[15px] font-semibold transition-colors ${
        onDark
          ? "bg-[var(--ink-panel-fg)] text-[var(--ink-panel)] hover:bg-white"
          : "bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
      }`}
    >
      {label} →
    </Link>
  );
}

function Chapter({ index, label }: { index: string; label: string }) {
  return (
    <div className="ohv-chapter">
      <span className="ch">
        <b>{index}</b> — {label}
      </span>
      <span className="rule" />
    </div>
  );
}

function SectionHead({
  children,
  sub,
  center = false,
}: {
  children: ReactNode;
  sub?: string;
  center?: boolean;
}) {
  return (
    <div className={`ohv-sec-head${center ? " center" : ""}`}>
      <h2>{children}</h2>
      {sub ? <p>{sub}</p> : null}
    </div>
  );
}

export default function HomePage() {
  return (
    <div id="top" className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink)] overflow-x-clip">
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

      {/* Navigation */}
      <header className="sticky top-0 z-40 h-16 border-b border-[var(--border)] bg-[var(--canvas)]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 h-full flex items-center justify-between gap-3 sm:gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[var(--ink)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--accent)] text-[10px] font-bold text-[var(--accent-fg)] font-mono">
              OH
            </span>
            <span>OpportunityHub</span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm text-[var(--ink-secondary)]"
          >
            <a href="#how-it-works" className="hover:text-[var(--ink)] transition-colors">
              How it works
            </a>
            <a href="#features" className="hover:text-[var(--ink)] transition-colors">
              Features
            </a>
            <a href="#faq" className="hover:text-[var(--ink)] transition-colors">
              FAQ
            </a>
          </nav>

          <Suspense fallback={<HeaderActionsFallback />}>
            <HeaderAuthActions />
          </Suspense>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="relative border-b border-[var(--border)] overflow-hidden">
          {/* Faint rule-line texture in hero background only */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--grid-hairline) 1px, transparent 1px), linear-gradient(to bottom, var(--grid-hairline) 1px, transparent 1px)",
              backgroundSize: "44px 44px",
              maskImage:
                "radial-gradient(ellipse 85% 100% at 65% 20%, black 15%, transparent 95%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 85% 100% at 65% 20%, black 15%, transparent 95%)",
            }}
          />

          <div className="relative max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12 py-12 sm:py-[72px] md:py-[88px] lg:min-h-[calc(100svh-64px)] flex items-center">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center w-full">
              {/* Left: copy */}
              <div className="lg:col-span-7 space-y-6">
                <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
                  For every job &amp; opportunity hunt
                </p>

                <h1 className="max-w-[14ch] font-serif-display text-[clamp(44px,5.4vw,76px)] leading-[0.98] tracking-[-0.03em] text-[var(--ink)] text-balance">
                  Know if you <span className="ohv-marker">qualify</span>
                  <br />
                  before you <em className="italic text-[var(--accent)]">apply</em>.
                </h1>

                <p className="max-w-[48ch] text-[16.5px] leading-[26px] md:text-[17px] md:leading-[28px] text-[var(--ink-secondary)]">
                  OpportunityHub does the hunting — nine job boards, Telegram
                  channels, RSS feeds, and any link or description you paste.
                  Every posting is checked against your profile, with the exact
                  sentence behind each verdict.
                </p>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-4 pt-2">
                  <Suspense
                    fallback={<StaticProfileCta label="Build my profile" />}
                  >
                    <AuthAwareProfileCta label="Build my profile" />
                  </Suspense>
                  <a
                    href="#features"
                    className="inline-flex items-center justify-center h-[52px] px-6 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] text-[15px] font-semibold text-[var(--ink)] hover:border-[var(--ink)] transition-colors"
                  >
                    Explore features
                  </a>
                </div>

                <p className="ohv-hero-note">
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M3 8.5l3.2 3L13 4.5" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  You stay in control. Nothing is sent without you.
                </p>
              </div>

              {/* Right: lens scene */}
              <div className="lg:col-span-5 w-full">
                <HeroVerdictDemo />
              </div>
            </div>
          </div>
        </section>

        {/* CH.01 — The problem */}
        <section className="py-16 sm:py-24">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12">
            <Chapter index="CH. 01" label="The problem" />
            <SectionHead
              sub="A post on Telegram, a link on LinkedIn, an email from a professor, a page on a company site. You're expected to read all of it, remember it — and guess whether you qualify."
            >
              Good opportunities are <em className="italic text-[var(--accent)]">scattered</em>.
              <br />
              Deadlines are <em className="italic text-[var(--accent)]">buried</em>.
            </SectionHead>

            <ScatterToList />
          </div>
        </section>

        {/* CH.02 — How it works */}
        <section
          id="how-it-works"
          className="scroll-mt-20 border-t border-[var(--border)] py-16 sm:py-24"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12">
            <Chapter index="CH. 02" label="How it works" />
            <SectionHead>
              Three steps from <em className="italic text-[var(--accent)]">messy posts</em> to clear answers.
            </SectionHead>

            <HowItWorksJourney />
          </div>
        </section>

        {/* CH.03 — Features */}
        <section
          id="features"
          className="scroll-mt-20 border-t border-[var(--border)] py-16 sm:py-24"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12">
            <Chapter index="CH. 03" label="Features" />
            <SectionHead
              sub="Nine job boards are built in — plus Telegram channels, RSS feeds, and any link you paste. Paste an application form and every question gets a drafted answer from your verified profile. You review — nothing submits itself."
            >
              It searches for you.{" "}
              <em className="italic text-[var(--accent)]">And keeps you in control.</em>
            </SectionHead>

            <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-6">
              Everything the platform does
            </p>

            <StickyStory />
          </div>
        </section>

        {/* CH.04 — The rule */}
        <section className="border-t border-[var(--border)] py-16 sm:py-24">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12">
            <Chapter index="CH. 04" label="The rule" />
            <SectionHead
              center
              sub="Lots of AI tools will invent experience to make you look like a match. We only use what you've actually told us and confirmed — and we never apply for you."
            >
              We never <em className="italic text-[var(--accent)]">make things up</em>.
            </SectionHead>

            <HonestyComparison />
          </div>
        </section>

        {/* CH.05 — FAQ (sage tint leading into the green close) */}
        <section
          id="faq"
          className="scroll-mt-20 border-t border-[var(--border)] py-16 sm:py-24"
          style={{
            background:
              "color-mix(in srgb, var(--surface-muted) 72%, var(--accent-soft))",
          }}
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-5 md:px-8 xl:px-12">
            <Chapter index="CH. 05" label="Questions" />
            <SectionHead center>
              Questions and <em className="italic text-[var(--accent)]">plain answers</em>.
            </SectionHead>

            <FaqAccordion />
          </div>
        </section>

        {/* CTA — forest panel */}
        <section className="ohv-ctafull" id="cta">
          <div className="ohv-ctafull-in">
            <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-[#9fd4b4] font-semibold">
              Ready when you are
            </p>
            <h2>
              Start with your <em>profile</em>.
            </h2>
            <div className="cta-row">
              <Suspense
                fallback={
                  <StaticProfileCta label="Build my profile" onDark />
                }
              >
                <AuthAwareProfileCta label="Build my profile" onDark />
              </Suspense>
              <span className="fine">nothing is sent without you</span>
            </div>
          </div>
        </section>
      </main>

      {/* Footer — green panel */}
      <footer className="ohv-footer">
        <div className="ohv-foot">
          <div>
            <Link href="/" className="ohv-foot-brand">
              <span className="bmk">OH</span>
              <span className="nm">OpportunityHub</span>
            </Link>
            <p className="ohv-foot-tag">
              Field notes for student opportunities — every verdict quoted,
              every send approved by you.
            </p>
            <span className="ohv-foot-status">
              <i />
              all systems honest
            </span>
          </div>

          <div className="ohv-foot-col">
            <h5>Product</h5>
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
          </div>

          <div className="ohv-foot-col">
            <h5>Account &amp; Legal</h5>
            <Link href="/login">Sign in</Link>
            <Link href="/login">Get started</Link>
            <Link href="/privacy">Privacy policy</Link>
            <Link href="/terms">Terms of use</Link>
          </div>

          <div className="ohv-foot-col">
            <h5>Developer</h5>
            <a href="mailto:cherinetderbie@gmail.com">
              cherinetderbie@gmail.com
            </a>
          </div>
        </div>
        <div className="ohv-foot-bar">
          <span>© 2026 OpportunityHub</span>
          <span>English · Amharic — Ethiopic supported</span>
          <a href="#top">Back to top ↑</a>
        </div>
      </footer>
    </div>
  );
}
