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

function getTimeGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatRelativeSync(iso: string | null | undefined, nowMs: number | null): string {
  if (!iso) return "Never synced";
  if (nowMs === null) return "Synced";
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "Never synced";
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
  profileName,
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
  const firstName = profileName?.trim().split(/\s+/)[0] || null;

  // Hydration-safe client state for time greeting, relative sync time, and banner dismissal
  const [greetingPrefix, setGreetingPrefix] = useState("Welcome back");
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
      const now = new Date();
      setGreetingPrefix(getTimeGreeting(now.getHours()));
      setNowMs(now.getTime());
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
    ? `last synced ${formatRelativeSync(lastRefreshedAt, nowMs)}`
    : "Never synced";

  const showProfileBanner = readinessPercent < 100 && !bannerDismissed;

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-2 border-b border-[var(--border)]">
        <div className="min-w-0 space-y-1">
          <h1 className="font-serif-display text-2xl sm:text-3xl leading-tight tracking-tight text-[var(--ink)] truncate">
            {firstName ? `${greetingPrefix}, ${firstName}` : greetingPrefix}
          </h1>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <span className="tabular-mono">
              {totalMatchesCount} {totalMatchesCount === 1 ? "match" : "matches"}
            </span>
            <span aria-hidden="true" className="text-[var(--ink-muted)]">
              ·
            </span>
            <span className="tabular-mono text-[var(--ink-muted)]">
              {syncText}
            </span>
            <button
              type="button"
              onClick={onCollect}
              disabled={collecting || profileIncomplete || activeSourcesCount === 0}
              aria-label="Sync sources"
              title="Sync sources"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-40"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.85}
                className={`h-3.5 w-3.5 ${collecting ? "animate-spin" : ""}`}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Right Actions: Primary CTA + Overflow Menu */}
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
            variant="primary"
            size="md"
            onClick={onDiscover}
            disabled={discovering || profileIncomplete}
            className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[40px] px-4"
          >
            <span>{discovering ? "Finding matches..." : "Find matches"}</span>
          </Button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className="inline-flex h-[44px] w-[44px] sm:h-[40px] sm:w-[40px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] font-mono text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            ?
          </button>

          <div className="relative">
            <button
              ref={menuTriggerRef}
              type="button"
              aria-label="More dashboard actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex h-[44px] w-[44px] sm:h-[40px] sm:w-[40px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
                className="absolute right-0 top-12 z-40 w-56 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 shadow-md space-y-0.5 text-xs"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={collecting || profileIncomplete || activeSourcesCount === 0}
                  onClick={() => {
                    setMenuOpen(false);
                    onCollect();
                  }}
                  className="w-full text-left rounded-[6px] px-3 py-2.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:bg-[var(--surface-muted)] disabled:opacity-50"
                >
                  {collecting ? "Syncing sources..." : "Sync sources"}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAnalyze();
                  }}
                  className="w-full text-left rounded-[6px] px-3 py-2.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:bg-[var(--surface-muted)]"
                >
                  Analyze URL / post
                </button>
                <Link
                  href="/sources"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="block w-full text-left rounded-[6px] px-3 py-2.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:bg-[var(--surface-muted)]"
                >
                  Manage sources ({activeSourcesCount})
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenShortcuts();
                  }}
                  className="w-full text-left rounded-[6px] px-3 py-2.5 text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:bg-[var(--surface-muted)]"
                >
                  Help &amp; shortcuts
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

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
