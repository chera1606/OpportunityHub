"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

const BANNER_DISMISS_KEY = "oh:profile-banner-dismissed";
const BANNER_EVENT = "oh:banner-change";

function subscribeBanner(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(BANNER_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(BANNER_EVENT, onChange);
  };
}

function readBannerDismissedSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(BANNER_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function formatRelativeSync(iso: string | null | undefined, nowMs: number | null): string {
  if (!iso) return "Never refreshed";
  if (nowMs === null) return "Refreshed";
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "Never refreshed";
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function DashboardHeader({
  readinessPercent,
  readinessHref = "/profile",
  lastRefreshedAt,
  activeSourcesCount,
  totalMatchesCount = 0,
  discovering = false,
  collecting = false,
  profileIncomplete = false,
  backgroundRunLabel,
  onOpenBackgroundRun,
  onDiscover,
  onCollect,
  onOpenAnalyze,
  onOpenShortcuts,
}: {
  profileName?: string | null;
  targetRole?: string | null;
  graduationYear?: number;
  readinessPercent: number;
  readinessHint?: string;
  readinessHref?: string;
  readinessActionLabel?: string;
  lastRefreshedAt?: string | null;
  activeSourcesCount: number;
  totalMatchesCount?: number;
  discovering?: boolean;
  collecting?: boolean;
  profileIncomplete?: boolean;
  backgroundRunLabel?: string | null;
  onOpenBackgroundRun?: () => void;
  onDiscover: () => void;
  onCollect: () => void;
  onOpenAnalyze: () => void;
  onOpenShortcuts: () => void;
}) {
  // Hydration-safe client state for relative sync time and banner dismissal
  const [nowMs, setNowMs] = useState<number | null>(null);
  const bannerDismissed = useSyncExternalStore(
    subscribeBanner,
    readBannerDismissedSnapshot,
    () => true
  );

  const [menuOpen, setMenuOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncClock = () => {
      setNowMs(Date.now());
    };
    const initTimer = window.setTimeout(syncClock, 0);
    const interval = window.setInterval(syncClock, 60_000);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        menuTriggerRef.current &&
        !menuTriggerRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const firstItem = menuRef.current?.querySelector<HTMLElement>(
      '[role="menuitem"]'
    );
    firstItem?.focus();
  }, [menuOpen]);

  function handleMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
    );
    if (items.length === 0) return;

    const currentIdx = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      setMenuOpen(false);
      menuTriggerRef.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = items[(currentIdx + 1) % items.length];
      next?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = items[(currentIdx - 1 + items.length) % items.length];
      prev?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  }

  function dismissBanner() {
    try {
      window.sessionStorage.setItem(BANNER_DISMISS_KEY, "1");
      window.dispatchEvent(new Event(BANNER_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  const syncText = lastRefreshedAt
    ? `Last synced ${formatRelativeSync(lastRefreshedAt, nowMs)}`
    : "Not synced yet";

  const showProfileBanner =
    totalMatchesCount > 0 && readinessPercent < 100 && !bannerDismissed;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Discover"
        description={`Jobs, internships, and scholarships checked against your profile · ${totalMatchesCount} ${totalMatchesCount === 1 ? "match" : "matches"} · ${syncText}`}
        action={
          <div className="flex items-center gap-2 shrink-0">
            {backgroundRunLabel && onOpenBackgroundRun ? (
              <button
                type="button"
                onClick={onOpenBackgroundRun}
                className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-2 rounded-[8px] border border-[var(--accent)] bg-[var(--accent-soft)] px-3 text-xs font-medium text-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-[6px] bg-[var(--accent)]"
                />
                <span>{backgroundRunLabel}</span>
              </button>
            ) : null}

            <Button
              variant="secondary"
              size="md"
              onClick={onOpenAnalyze}
              className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[40px] px-4"
            >
              Paste a job post
            </Button>

            <Button
              variant="primary"
              size="md"
              onClick={onDiscover}
              disabled={discovering || profileIncomplete}
              className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[40px] px-4"
            >
              <span>{discovering ? "Finding matching jobs..." : "Find matching jobs"}</span>
            </Button>

            <button
              type="button"
              suppressHydrationWarning
              onClick={onOpenShortcuts}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="cursor-pointer inline-flex h-[44px] w-[44px] sm:h-[40px] sm:w-[40px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] font-mono text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              ?
            </button>

            <div className="relative">
              <button
                ref={menuTriggerRef}
                type="button"
                suppressHydrationWarning
                aria-label="More dashboard actions"
                title="More dashboard actions (refresh listings, manage sources, shortcuts)"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                className="cursor-pointer inline-flex h-[44px] w-[44px] sm:h-[40px] sm:w-[40px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <span aria-hidden="true" className="font-mono text-base leading-none">
                  ⋯
                </span>
              </button>

              {menuOpen ? (
                <div
                  ref={menuRef}
                  role="menu"
                  aria-label="Dashboard actions"
                  onKeyDown={handleMenuKeyDown}
                  className="absolute right-0 top-12 z-40 w-64 sm:w-72 rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-overlay)] space-y-1 text-xs"
                >
                  <button
                    type="button"
                    role="menuitem"
                    disabled={collecting || profileIncomplete || activeSourcesCount === 0}
                    title={
                      activeSourcesCount === 0
                        ? "Enable at least one source in Manage sources to refresh listings"
                        : profileIncomplete
                          ? "Complete your profile first to refresh listings"
                          : "Fetch the newest job postings from your active sources into Discovery"
                    }
                    onClick={() => {
                      setMenuOpen(false);
                      onCollect();
                    }}
                    className="group cursor-pointer w-full text-left rounded-[7px] px-3 py-2.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:bg-[var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                  >
                    <span className="block font-medium text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                      {collecting ? "Refreshing listings..." : "Refresh listings"}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[var(--ink-muted)]">
                      {activeSourcesCount === 0
                        ? "Enable at least one job source first"
                        : profileIncomplete
                          ? "Complete your profile to refresh"
                          : "Fetch the newest job posts from your active sources"}
                    </span>
                  </button>
                  <Link
                    href="/sources"
                    role="menuitem"
                    title="Enable, disable, or add job boards, RSS feeds, and Telegram channels"
                    onClick={() => setMenuOpen(false)}
                    className="group cursor-pointer block w-full text-left rounded-[7px] px-3 py-2.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:bg-[var(--surface-muted)] transition-colors"
                  >
                    <span className="block font-medium text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                      Manage sources ({activeSourcesCount})
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[var(--ink-muted)]">
                      Turn job boards, RSS feeds, or Telegram channels on or off
                    </span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    title="View keyboard shortcuts and quick navigation tips"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenShortcuts();
                    }}
                    className="group cursor-pointer w-full text-left rounded-[7px] px-3 py-2.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:bg-[var(--surface-muted)] transition-colors"
                  >
                    <span className="block font-medium text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                      Help &amp; shortcuts
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[var(--ink-muted)]">
                      View keyboard shortcuts and quick navigation tips (?)
                    </span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        }
      />

      {/* Slim Dismissible Profile Verification Banner (only when < 100%) */}
      {showProfileBanner ? (
        <div
          role="region"
          aria-label="Profile completion"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs"
        >
          <p className="text-[var(--ink-secondary)]">
            Your profile is{" "}
            <span className="tabular-mono font-semibold text-[var(--ink)]">
              {readinessPercent}%
            </span>{" "}
            complete. Add your CV for better matches.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={readinessHref}
              className="min-h-[32px] inline-flex items-center font-semibold text-[var(--accent)] hover:underline"
            >
              Complete
            </Link>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Dismiss profile completion banner"
              className="min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] inline-flex items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              ×
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
