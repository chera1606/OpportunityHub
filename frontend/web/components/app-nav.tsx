"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { apiFetch } from "@/lib/api-browser";
import type { AuthUser } from "@/lib/auth/session";
import { formatDateDisplay } from "@/lib/deadline-utils";
import {
  getNavBadge,
  isRouteActive,
  resolveChordHref,
  resolveJourneyDotTarget,
  resolveShowLabels,
} from "@/lib/nav-state";
import {
  MOBILE_BAR_KEYS,
  PRIMARY_NAV_ITEMS,
  ROUTE_TITLES,
} from "@/components/shell/nav-config";
import {
  BellIcon,
  HelpIcon,
  LogoutIcon,
  NavIcon,
  SearchIcon,
  ThemeIcon,
} from "@/components/shell/nav-icons";
import { clearCrossUserClientState } from "@/lib/auth/client-isolation";
import { resetOnboardingForReplay } from "@/lib/onboarding-store";
import {
  shouldShowFirstRunGuide,
  type OnboardingProgress,
} from "@/lib/onboarding-guide";
import {
  emptyState,
  readRepliesState,
  subscribeReplies,
  unreadReplyCount,
} from "@/lib/replies/store";
import {
  CommandPalette,
  type CommandPaletteOpportunity,
  type CommandPaletteSource,
} from "@/components/ui/command-palette";
import { Drawer } from "@/components/ui/drawer";

type OpenMenuKind = "bell" | "help" | "user" | null;

const EMPTY_REPLIES_SNAPSHOT = emptyState();

export interface UrgentNavDeadline {
  id: string;
  title: string;
  organization: string;
  deadline: string;
  daysLeft?: number | null;
}

const PREF_EVENT = "oh:pref-change";
const SHOW_LABELS_KEY = "oh:nav-show-labels";
const NAV_LAYOUT_KEY = "oh:nav-layout";
const URGENT_DISMISS_KEY = "oh:urgent-banner-dismissed";

function subscribePref(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(PREF_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PREF_EVENT, onChange);
  };
}

function readShowLabelsRaw(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(SHOW_LABELS_KEY);
}

function readThemeSnapshot(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.localStorage.getItem("oh:theme") === "dark" ? "dark" : "light";
}

function readNavLayoutSnapshot(): "top" | "sidebar" {
  if (typeof window === "undefined") return "top";
  return window.sessionStorage.getItem(NAV_LAYOUT_KEY) === "sidebar"
    ? "sidebar"
    : "top";
}

function readOnboardingDismissed(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem("oh:onboarding-dismissed") === "1";
}

function readUrgentDismissed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(URGENT_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function AppNav({
  user,
  pipelineCount,
  urgentDeadlinesCount = 0,
  urgentItems = [],
  savedOpportunities = [],
  navSources = [],
  onboardingProgress,
  onboardingCompletedAt = null,
  children,
}: {
  user: AuthUser;
  pipelineCount: number;
  activeSourcesCount?: number;
  urgentDeadlinesCount?: number;
  urgentItems?: UrgentNavDeadline[];
  savedOpportunities?: CommandPaletteOpportunity[];
  navSources?: CommandPaletteSource[];
  onboardingProgress?: OnboardingProgress;
  onboardingCompletedAt?: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const storedShowLabels = useSyncExternalStore(
    subscribePref,
    readShowLabelsRaw,
    () => null
  );
  const theme = useSyncExternalStore(
    subscribePref,
    readThemeSnapshot,
    () => "light"
  );
  const navLayout = useSyncExternalStore(
    subscribePref,
    readNavLayoutSnapshot,
    () => "top"
  );
  const onboardingDismissed = useSyncExternalStore(
    subscribePref,
    readOnboardingDismissed,
    () => true
  );
  const urgentDismissed = useSyncExternalStore(
    subscribePref,
    readUrgentDismissed,
    () => true
  );
  const repliesState = useSyncExternalStore(
    subscribeReplies,
    readRepliesState,
    () => EMPTY_REPLIES_SNAPSHOT
  );

  const repliesUnread = unreadReplyCount(repliesState);
  const isFirstRunActive = shouldShowFirstRunGuide({
    onboardingCompletedAt,
    dismissedLocally: onboardingDismissed,
    snoozedSession: false,
    savedCount: pipelineCount,
    replayed: false,
  });
  const showLabels = resolveShowLabels({
    storedPref: storedShowLabels,
    isFirstRunGuideActive: isFirstRunActive,
  });
  const journeyDotTarget = resolveJourneyDotTarget({
    progress: onboardingProgress,
    onboardingCompletedAt,
    dismissedLocally: onboardingDismissed,
  });

  const [moreOpen, setMoreOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<{
    kind: OpenMenuKind;
    route: string;
  }>({ kind: null, route: pathname });

  const bellTriggerRef = useRef<HTMLButtonElement>(null);
  const helpTriggerRef = useRef<HTMLButtonElement>(null);
  const userTriggerRef = useRef<HTMLButtonElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const helpRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const chordRef = useRef<number | null>(null);

  const bellOpen = openMenu.route === pathname && openMenu.kind === "bell";
  const helpOpen = openMenu.route === pathname && openMenu.kind === "help";
  const userMenuOpen = openMenu.route === pathname && openMenu.kind === "user";

  const closeMenus = useCallback((returnFocusTo?: OpenMenuKind) => {
    setOpenMenu({ kind: null, route: pathname });
    if (returnFocusTo === "bell") bellTriggerRef.current?.focus();
    else if (returnFocusTo === "help") helpTriggerRef.current?.focus();
    else if (returnFocusTo === "user") userTriggerRef.current?.focus();
  }, [pathname]);

  const toggleMenu = useCallback(
    (kind: Exclude<OpenMenuKind, null>) => {
      setOpenMenu((prev) =>
        prev.route === pathname && prev.kind === kind
          ? { kind: null, route: pathname }
          : { kind, route: pathname }
      );
    },
    [pathname]
  );

  // Sync theme & low-data attributes
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    document.documentElement.removeAttribute("data-low-data");
  }, []);

  // Track scroll (passive) without visual glass/transparent header flicker

  // Hide mobile bottom bar when on-screen keyboard is active (<640px)
  useEffect(() => {
    function checkKeyboard(e?: FocusEvent) {
      if (window.innerWidth >= 640) {
        setKeyboardOpen(false);
        return;
      }
      const activeEl = (e?.target as HTMLElement | null) ?? document.activeElement;
      const tag = activeEl?.tagName?.toLowerCase();
      const isTextInput =
        tag === "input" ||
        tag === "textarea" ||
        Boolean((activeEl as HTMLElement | null)?.isContentEditable);
      const vv = window.visualViewport;
      const viewportShrunk = vv ? vv.height < window.innerHeight * 0.78 : false;
      setKeyboardOpen(isTextInput || viewportShrunk);
    }

    function onFocusOut() {
      window.setTimeout(() => checkKeyboard(), 60);
    }

    const onResize = () => checkKeyboard();
    window.addEventListener("focusin", checkKeyboard);
    window.addEventListener("focusout", onFocusOut);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("focusin", checkKeyboard);
      window.removeEventListener("focusout", onFocusOut);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, []);

  // Global keyboard shortcuts (Ctrl+K, Esc, G-chords with peek)
  useEffect(() => {
    function clearChord() {
      if (chordRef.current !== null) window.clearTimeout(chordRef.current);
      chordRef.current = null;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        closeMenus();
        setMoreOpen(false);
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (e.key === "Escape") {
        const activeKind =
          openMenu.route === pathname ? openMenu.kind : null;
        closeMenus(activeKind);
        setMoreOpen(false);
        clearChord();
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const inEditable =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        Boolean(target?.isContentEditable);
      if (inEditable || e.ctrlKey || e.metaKey || e.altKey) return;

      if (chordRef.current !== null) {
        const dest = resolveChordHref(e.key);
        clearChord();
        if (dest) {
          e.preventDefault();
          router.push(dest);
        }
        return;
      }

      if (e.key.toLowerCase() === "g") {
        chordRef.current = window.setTimeout(() => clearChord(), 900);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      clearChord();
    };
  }, [closeMenus, openMenu, pathname, router]);

  // Outside-click menu dismissal
  useEffect(() => {
    if (!bellOpen && !helpOpen && !userMenuOpen) return;
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (bellOpen && bellRef.current && !bellRef.current.contains(target)) {
        closeMenus();
      }
      if (helpOpen && helpRef.current && !helpRef.current.contains(target)) {
        closeMenus();
      }
      if (userMenuOpen && userRef.current && !userRef.current.contains(target)) {
        closeMenus();
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [bellOpen, helpOpen, userMenuOpen, closeMenus]);

  const toggleSidebarLayout = useCallback(() => {
    const next = readNavLayoutSnapshot() === "sidebar" ? "top" : "sidebar";
    window.sessionStorage.setItem(NAV_LAYOUT_KEY, next);
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    const next = readThemeSnapshot() === "dark" ? "light" : "dark";
    window.localStorage.setItem("oh:theme", next);
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  function dismissUrgentBanner() {
    try {
      window.sessionStorage.setItem(URGENT_DISMISS_KEY, "1");
      window.dispatchEvent(new Event(PREF_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      clearCrossUserClientState();
      window.location.assign("/login");
    }
  }

  const userInitial = (user.name || user.email || "U")
    .slice(0, 1)
    .toUpperCase();
  const urgentTotal =
    urgentItems.length > 0 ? urgentItems.length : urgentDeadlinesCount;
  const bellBadgeCount = urgentTotal + repliesUnread;
  const pageTitle =
    pathname.startsWith("/replies")
      ? ROUTE_TITLES["/replies"]
      : ROUTE_TITLES[pathname] ?? "Workspace";

  // Show global 48h urgent notice in dedicated slot below bar
  const urgent48h = urgentItems.find(
    (item) => typeof item.daysLeft === "number" && item.daysLeft <= 2
  );
  const showUrgentSlot = Boolean(urgent48h) && !urgentDismissed;

  if (pathname === "/welcome") {
    return <>{children}</>;
  }

  return (
    <div
      className={`flex flex-col bg-[var(--canvas)] text-[var(--ink)] overflow-x-clip ${
        pathname === "/chat" ? "h-[100dvh] overflow-hidden" : "min-h-[100dvh]"
      }`}
    >
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[8px] focus:bg-[var(--accent)] focus:px-3 focus:py-2 focus:text-xs font-medium text-[var(--accent-fg)]"
      >
        Skip to main content
      </a>

      {/* Sticky Flat Top Bar (no glass/blur) */}
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 min-[1440px]:px-10 flex items-center justify-between gap-3">
          {/* Left: Brand */}
          <div className="flex items-center gap-2.5 shrink-0 min-w-0">
            <Link
              href="/"
              title="OpportunityHub — Home"
              className="flex items-center gap-2 shrink-0 rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--accent)] text-xs font-bold tracking-tight text-[var(--accent-fg)]">
                OH
              </span>
              <span className="hidden min-[1100px]:inline text-sm font-semibold tracking-tight text-[var(--ink)]">
                OpportunityHub
              </span>
            </Link>

            {/* Mobile Page Title (<640px) */}
            <span className="sm:hidden truncate text-sm font-semibold tracking-tight text-[var(--ink)]">
              {pageTitle}
            </span>
          </div>

          {/* Tablet & Desktop Horizontal Nav (hidden when Sidebar layout is active) */}
          {navLayout === "top" ? (
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1"
          >
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = isRouteActive(pathname, item.href);
              const badge = getNavBadge(item.key, {
                urgentDeadlinesCount: urgentTotal,
                repliesUnread,
              });

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={`${item.label} — ${item.caption} (${item.shortcut})`}
                  className={`inline-flex h-9 items-center gap-2 rounded-[8px] px-2.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--status-matched-border)] font-semibold"
                      : "border border-transparent text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <NavIcon name={item.key} />
                  <span className={showLabels || active ? "inline" : "hidden lg:inline"}>
                    {item.label}
                  </span>
                  {badge !== null ? (
                    <span
                      className={`tabular-mono rounded-[6px] px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                        active
                          ? "bg-[var(--surface)] text-[var(--accent)]"
                          : "bg-[var(--surface-muted)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      {badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
          ) : null}

          {/* Right: Search, Bell, Help (lg+), Theme (lg+), Profile Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              suppressHydrationWarning
              onClick={() => {
                closeMenus();
                setMoreOpen(false);
                setPaletteOpen(true);
              }}
              aria-label="Search or jump (Ctrl+K)"
              title="Search or jump (Ctrl+K)"
              className="inline-flex h-11 w-11 sm:h-9 sm:w-9 xl:w-auto items-center justify-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] xl:px-3 text-xs whitespace-nowrap shrink-0 text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <SearchIcon />
              <span className="hidden xl:inline text-left">Search or jump</span>
              <kbd className="hidden min-[1360px]:inline-flex items-center rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
                Ctrl K
              </kbd>
            </button>

            {/* Notifications Bell (Deadlines + Replies) */}
            <div ref={bellRef} className="relative">
              <button
                ref={bellTriggerRef}
                type="button"
                suppressHydrationWarning
                onClick={() => toggleMenu("bell")}
                aria-expanded={bellOpen}
                aria-label={`Notifications (${bellBadgeCount})`}
                title="Deadlines & replies"
                className="relative inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <BellIcon />
                {bellBadgeCount > 0 ? (
                  <span className="absolute -top-1 -right-1 inline-flex min-w-[16px] h-4 items-center justify-center rounded-[6px] border border-[var(--status-closing-border)] bg-[var(--status-closing-bg)] px-1 font-mono tabular-nums text-[10px] font-semibold text-[var(--status-closing-fg)]">
                    {bellBadgeCount}
                  </span>
                ) : null}
              </button>

              {bellOpen ? (
                <div
                  role="dialog"
                  aria-label="Notifications"
                  className="absolute right-0 top-12 sm:top-11 z-50 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-3 shadow-[var(--shadow-overlay)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ink)]">
                      Closing within 7 days
                    </span>
                    <Link
                      href="/pipeline?kpi=closing_soon"
                      onClick={() => closeMenus()}
                      className="text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  {urgentItems.length === 0 ? (
                    <p className="py-1 text-xs text-[var(--ink-muted)]">
                      No saved deadlines closing in the next 7 days.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--border)]">
                      {urgentItems.slice(0, 4).map((item) => (
                        <li key={item.id} className="py-2 first:pt-1 last:pb-1">
                          <Link
                            href={`/pipeline?open=${encodeURIComponent(item.id)}`}
                            onClick={() => closeMenus()}
                            className="block rounded-[6px] px-1.5 py-1 hover:bg-[var(--surface-muted)] transition-colors"
                          >
                            <p className="truncate text-xs font-medium text-[var(--ink)]">
                              {item.title}
                            </p>
                            <p className="truncate text-[11px] font-mono tabular-nums text-[var(--status-closing-fg)]">
                              {item.organization} · {formatDateDisplay(item.deadline)}
                            </p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="border-t border-[var(--border)] pt-2.5 flex items-center justify-between text-xs">
                    <span className="text-[var(--ink-secondary)]">
                      Unread employer replies
                    </span>
                    <Link
                      href="/replies"
                      onClick={() => closeMenus()}
                      className="tabular-mono font-semibold text-[var(--accent)] hover:underline"
                    >
                      {repliesUnread > 0 ? `${repliesUnread} unread →` : "Open inbox"}
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Help Menu (Desktop lg+) */}
            <div ref={helpRef} className="relative hidden lg:block">
              <button
                ref={helpTriggerRef}
                type="button"
                suppressHydrationWarning
                onClick={() => toggleMenu("help")}
                aria-expanded={helpOpen}
                aria-haspopup="menu"
                aria-label="Help and shortcuts"
                title="Help, tour & shortcuts"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <HelpIcon />
              </button>

              {helpOpen ? (
                <div
                  role="menu"
                  aria-label="Help menu"
                  className="absolute right-0 top-11 z-50 w-64 rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-2 space-y-1 text-xs shadow-[var(--shadow-overlay)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenus();
                      resetOnboardingForReplay(user.id);
                      void apiFetch("/api/onboarding", {
                        method: "POST",
                        body: JSON.stringify({ action: "reset" }),
                      }).catch(() => {});
                      if (pathname !== "/dashboard") {
                        router.push("/dashboard");
                      }
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 text-left font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <span>Replay getting-started tour</span>
                  </button>
                  <div className="border-t border-[var(--border)] pt-2 px-2.5 pb-1.5 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      Keyboard shortcuts
                    </p>
                    <div className="flex justify-between text-[11px] text-[var(--ink-secondary)]">
                      <span>Search or jump</span>
                      <kbd className="font-mono text-[var(--ink)]">Ctrl K</kbd>
                    </div>
                    <div className="flex justify-between text-[11px] text-[var(--ink-secondary)]">
                      <span>Discover / Pipeline / Replies</span>
                      <kbd className="font-mono text-[var(--ink)]">G D / P / R</kbd>
                    </div>
                    <div className="flex justify-between text-[11px] text-[var(--ink-secondary)]">
                      <span>Sources / Advisor</span>
                      <kbd className="font-mono text-[var(--ink)]">G S / A</kbd>
                    </div>
                  </div>
                  <div className="border-t border-[var(--border)] pt-2 px-2.5 pb-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      What&apos;s new
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-secondary)]">
                      Unified Discover home, 5-destination top bar, and Employer Replies inbox.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Dark / Light Mode Toggle (Always visible on sm+) */}
            <button
              type="button"
              suppressHydrationWarning
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
              }
              title={
                theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
              }
              className="hidden sm:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <ThemeIcon dark={theme === "dark"} />
            </button>

            {/* Profile & Preferences Menu */}
            <div ref={userRef} className="relative">
              <button
                ref={userTriggerRef}
                type="button"
                suppressHydrationWarning
                onClick={() => toggleMenu("user")}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-label={`${user.name} profile and settings`}
                title={`${user.name} · Profile & settings`}
                className={`relative inline-flex h-11 w-11 sm:h-9 sm:w-auto items-center justify-center gap-2 rounded-[8px] border sm:px-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  pathname === "/profile"
                    ? "border-[var(--status-matched-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]"
                }`}
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent)]">
                  {userInitial}
                </span>
                <span className="hidden xl:inline max-w-[88px] truncate text-xs font-medium">
                  {user.name.split(/\s+/)[0]}
                </span>
                {journeyDotTarget === "profile" ? (
                  <span
                    aria-label="Recommended next onboarding step"
                    className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-[var(--accent)]"
                  />
                ) : null}
              </button>

              {userMenuOpen ? (
                <div
                  role="menu"
                  aria-label="Profile menu"
                  className="absolute right-0 top-12 sm:top-11 z-50 w-60 rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 space-y-0.5 text-xs shadow-[var(--shadow-overlay)]"
                >
                  <div className="px-2.5 py-2 border-b border-[var(--border)] mb-1">
                    <p className="truncate font-semibold text-[var(--ink)]">
                      {user.name}
                    </p>
                    <p className="truncate text-[11px] text-[var(--ink-muted)]">
                      {user.email}
                    </p>
                  </div>
                  <Link
                    href="/profile"
                    role="menuitem"
                    onClick={() => closeMenus()}
                    className="flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <span className="flex items-center gap-2">
                      <NavIcon name="profile" />
                      <span>Profile &amp; Verification</span>
                    </span>
                    {journeyDotTarget === "profile" ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                    ) : null}
                  </Link>
                  <Link
                    href="/profile?tab=preferences"
                    role="menuitem"
                    onClick={() => closeMenus()}
                    className="flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <NavIcon name="replies" />
                    <span>Email &amp; Gmail Settings</span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={toggleSidebarLayout}
                    className="w-full flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <span>Sidebar navigation</span>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      {navLayout === "sidebar" ? "On" : "Off"}
                    </span>
                  </button>
                  {/* Tablet-collapsed Theme & Help items */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={toggleTheme}
                    className="lg:hidden w-full flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <span className="flex items-center gap-2">
                      <ThemeIcon dark={theme === "dark"} />
                      <span>Appearance</span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      {theme === "dark" ? "Dark" : "Light"}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenus();
                      resetOnboardingForReplay(user.id);
                      void apiFetch("/api/onboarding", {
                        method: "POST",
                        body: JSON.stringify({ action: "reset" }),
                      }).catch(() => {});
                      if (pathname !== "/dashboard") {
                        router.push("/dashboard");
                      }
                    }}
                    className="lg:hidden w-full flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <HelpIcon />
                    <span>Replay getting-started tour</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleLogout()}
                    disabled={loggingOut}
                    className="w-full flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-[var(--status-missing-fg)] hover:bg-[var(--status-missing-bg)] disabled:opacity-50"
                  >
                    <LogoutIcon />
                    <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {/* Dedicated Global Urgent-Deadline Banner Slot (<= 48h) */}
      {showUrgentSlot && urgent48h ? (
        <div
          role="region"
          aria-label="Urgent deadline notice"
          className="border-b border-[var(--status-closing-border)] bg-[var(--status-closing-bg)] text-[var(--status-closing-fg)]"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 min-[1440px]:px-10 py-2 flex items-center justify-between gap-3 text-xs">
            <p className="truncate font-medium">
              <span className="font-semibold">
                {urgent48h.daysLeft !== undefined && urgent48h.daysLeft !== null && urgent48h.daysLeft <= 0
                  ? "Due today:"
                  : `Closing in ${urgent48h.daysLeft}d:`}
              </span>{" "}
              {urgent48h.title} ({urgent48h.organization})
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href={`/pipeline?open=${encodeURIComponent(urgent48h.id)}`}
                className="font-semibold underline underline-offset-2 hover:opacity-80"
              >
                Open checklist →
              </Link>
              <button
                type="button"
                onClick={dismissUrgentBanner}
                aria-label="Dismiss urgent deadline banner"
                className="rounded-[6px] px-1.5 py-0.5 hover:bg-black/10"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Workspace (with optional Desktop Sidebar) */}
      <div className="flex-1 flex min-h-0">
        {navLayout === "sidebar" ? (
          <aside
            aria-label="Sidebar navigation"
            className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] md:flex lg:w-64"
          >
            <nav
              aria-label="Sidebar primary navigation"
              className="flex-1 space-y-1 overflow-y-auto p-3 [scrollbar-width:thin]"
            >
              <p className="px-3 pb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                Workspace
              </p>
              {PRIMARY_NAV_ITEMS.map((item) => {
                const active = isRouteActive(pathname, item.href);
                const badge = getNavBadge(item.key, {
                  urgentDeadlinesCount: urgentTotal,
                  repliesUnread,
                });

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center justify-between gap-2 rounded-[10px] px-3 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      active
                        ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <NavIcon name={item.key} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {badge !== null ? (
                      <span
                        className={`tabular-mono rounded-[6px] px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                          active
                            ? "bg-[var(--surface)] text-[var(--accent)]"
                            : "bg-[var(--surface-muted)] text-[var(--ink-secondary)]"
                        }`}
                      >
                        {badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>

            <div className="shrink-0 space-y-1 border-t border-[var(--border)] p-3">
              <Link
                href="/profile"
                className={`flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  pathname === "/profile"
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                }`}
              >
                <NavIcon name="profile" />
                <span>Profile &amp; Verification</span>
              </Link>
              <button
                type="button"
                onClick={toggleSidebarLayout}
                className="w-full rounded-[10px] px-3 py-2 text-left font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                Use top bar
              </button>
            </div>
          </aside>
        ) : null}

        <main
          id="workspace-main"
          className={`flex flex-1 min-w-0 flex-col ${
            pathname === "/chat" ? "min-h-0 overflow-hidden" : ""
          }`}
        >
          <div
            className={
              pathname === "/chat"
                ? "flex min-h-0 w-full flex-1 flex-col overflow-hidden p-0 pb-[calc(64px+env(safe-area-inset-bottom))] md:p-3 lg:p-4"
                : "flex min-h-0 w-full max-w-[1440px] mx-auto flex-1 flex-col px-4 pt-4 pb-[calc(64px+16px+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 md:pb-8 lg:p-8 min-[1440px]:p-10"
            }
          >
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (<768px; hides over on-screen keyboard) */}
      {!keyboardOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16 px-1">
            {PRIMARY_NAV_ITEMS.filter((item) =>
              MOBILE_BAR_KEYS.includes(item.key)
            ).map((item) => {
              const active = isRouteActive(pathname, item.href);
              const badge = getNavBadge(item.key, {
                urgentDeadlinesCount: urgentTotal,
                repliesUnread,
              });
              const hasJourneyDot = journeyDotTarget === item.key;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] min-w-0 rounded-[8px] px-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    active
                      ? "text-[var(--accent)] font-semibold"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  <span className="relative inline-flex items-center justify-center">
                    <NavIcon name={item.key} />
                    {badge !== null ? (
                      <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-[16px] h-4 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] px-1 font-mono tabular-nums text-[10px] font-semibold text-[var(--ink)]">
                        {badge}
                      </span>
                    ) : hasJourneyDot ? (
                      <span className="absolute -top-1 -right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                    ) : null}
                  </span>
                  <span className="truncate max-w-full leading-none">
                    {item.shortLabel}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}

      {/* Mobile "More" Sheet */}
      <Drawer
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={user.name}
        subtitle={user.email}
      >
        <div className="space-y-2 text-sm">
          <Link
            href="/replies"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <NavIcon name="replies" />
            <span>Employer replies</span>
            {repliesUnread > 0 ? (
              <span className="ml-auto tabular-mono text-xs font-semibold text-[var(--accent)]">
                {repliesUnread}
              </span>
            ) : null}
          </Link>
          <Link
            href="/sources"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <NavIcon name="sources" />
            <span>Sources &amp; Telegram Feeds</span>
          </Link>
          <Link
            href="/profile"
            onClick={() => setMoreOpen(false)}
            className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <span className="flex items-center gap-3">
              <NavIcon name="profile" />
              <span>Profile &amp; Verification</span>
            </span>
            {journeyDotTarget === "profile" ? (
              <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
            ) : null}
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <span className="flex items-center gap-3">
              <ThemeIcon dark={theme === "dark"} />
              <span>Appearance</span>
            </span>
            <span className="font-mono text-xs text-[var(--ink-muted)]">
              {theme === "dark" ? "Dark" : "Light"}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleSidebarLayout}
            className="w-full flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <span>Sidebar navigation</span>
            <span className="font-mono text-xs text-[var(--ink-muted)]">
              {navLayout === "sidebar" ? "On" : "Off"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              resetOnboardingForReplay(user.id);
              void apiFetch("/api/onboarding", {
                method: "POST",
                body: JSON.stringify({ action: "reset" }),
              }).catch(() => {});
              if (pathname !== "/dashboard") {
                router.push("/dashboard");
              }
            }}
            className="w-full flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <HelpIcon />
            <span>Replay getting-started tour</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="w-full flex items-center gap-3 rounded-[8px] border border-[var(--status-missing-border)] bg-[var(--status-missing-bg)] px-4 py-3 font-medium text-[var(--status-missing-fg)] disabled:opacity-50"
          >
            <LogoutIcon />
            <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
          </button>
        </div>
      </Drawer>

      {paletteOpen ? (
        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          onToggleTheme={toggleTheme}
          savedOpportunities={savedOpportunities}
          sources={navSources}
        />
      ) : null}
    </div>
  );
}
