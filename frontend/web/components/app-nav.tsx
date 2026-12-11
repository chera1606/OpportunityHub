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
  CHORD_SHORTCUTS,
  MOBILE_BAR_KEYS,
  PRIMARY_NAV_ITEMS,
  ROUTE_TITLES,
  type NavKey,
} from "@/components/shell/nav-config";
import {
  BellIcon,
  HelpIcon,
  LogoutIcon,
  NavIcon,
  SearchIcon,
  ThemeIcon,
} from "@/components/shell/nav-icons";
import {
  FirstRunGuide,
  triggerOnboardingReplay,
} from "@/components/onboarding/first-run-guide";
import type { OnboardingProgress } from "@/lib/onboarding-guide";
import {
  CommandPalette,
  type CommandPaletteOpportunity,
} from "@/components/ui/command-palette";
import { Drawer } from "@/components/ui/drawer";

type OpenMenuKind = "bell" | "help" | "user" | null;

export interface UrgentNavDeadline {
  id: string;
  title: string;
  organization: string;
  deadline: string;
}

const PREF_EVENT = "oh:pref-change";

function subscribePref(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(PREF_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PREF_EVENT, onChange);
  };
}

function readCompactNavSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("oh:nav-compact") === "1";
}

function readThemeSnapshot(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.localStorage.getItem("oh:theme") === "dark" ? "dark" : "light";
}

function readLowDataSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("oh:low-data") === "1";
}

export function AppNav({
  user,
  pipelineCount,
  activeSourcesCount,
  urgentDeadlinesCount = 0,
  urgentItems = [],
  savedOpportunities = [],
  onboardingProgress,
  onboardingCompletedAt = null,
  children,
}: {
  user: AuthUser;
  pipelineCount: number;
  activeSourcesCount: number;
  urgentDeadlinesCount?: number;
  urgentItems?: UrgentNavDeadline[];
  savedOpportunities?: CommandPaletteOpportunity[];
  onboardingProgress?: OnboardingProgress;
  onboardingCompletedAt?: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const compactNav = useSyncExternalStore(
    subscribePref,
    readCompactNavSnapshot,
    () => false
  );
  const theme = useSyncExternalStore(
    subscribePref,
    readThemeSnapshot,
    () => "light"
  );
  const lowData = useSyncExternalStore(
    subscribePref,
    readLowDataSnapshot,
    () => false
  );

  const [moreOpen, setMoreOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<{
    kind: OpenMenuKind;
    route: string;
  }>({ kind: null, route: pathname });

  const bellRef = useRef<HTMLDivElement>(null);
  const helpRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const chordRef = useRef<number | null>(null);

  const bellOpen = openMenu.route === pathname && openMenu.kind === "bell";
  const helpOpen = openMenu.route === pathname && openMenu.kind === "help";
  const userMenuOpen = openMenu.route === pathname && openMenu.kind === "user";

  const closeMenus = useCallback(() => {
    setOpenMenu({ kind: null, route: pathname });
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

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    if (lowData) {
      document.documentElement.setAttribute("data-low-data", "true");
    } else {
      document.documentElement.removeAttribute("data-low-data");
    }
  }, [lowData]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        closeMenus();
        setMoreOpen(false);
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (e.key === "Escape") {
        closeMenus();
        setMoreOpen(false);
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

      const key = e.key.toLowerCase();
      if (chordRef.current !== null) {
        window.clearTimeout(chordRef.current);
        chordRef.current = null;
        const dest = CHORD_SHORTCUTS[key];
        if (dest) {
          e.preventDefault();
          router.push(dest);
        }
        return;
      }

      if (key === "g") {
        chordRef.current = window.setTimeout(() => {
          chordRef.current = null;
        }, 800);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (chordRef.current !== null) {
        window.clearTimeout(chordRef.current);
      }
    };
  }, [closeMenus, router]);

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

  const toggleCompactNav = useCallback(() => {
    const next = !readCompactNavSnapshot();
    window.localStorage.setItem("oh:nav-compact", next ? "1" : "0");
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    const next = readThemeSnapshot() === "dark" ? "light" : "dark";
    window.localStorage.setItem("oh:theme", next);
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  const toggleLowData = useCallback(() => {
    const next = !readLowDataSnapshot();
    window.localStorage.setItem("oh:low-data", next ? "1" : "0");
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      setLoggingOut(false);
    }
  }

  function getBadge(key: NavKey): number | null {
    if (key === "pipeline" && pipelineCount > 0) return pipelineCount;
    if (key === "sources" && activeSourcesCount > 0) return activeSourcesCount;
    return null;
  }

  const userInitial = (user.name || user.email || "U")
    .slice(0, 1)
    .toUpperCase();
  const urgentTotal =
    urgentItems.length > 0 ? urgentItems.length : urgentDeadlinesCount;
  const pageTitle = ROUTE_TITLES[pathname] ?? "Workspace";

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--canvas)] text-[var(--ink)] overflow-x-clip">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[8px] focus:bg-[var(--accent)] focus:px-3 focus:py-2 focus:text-xs font-medium text-[var(--accent-fg)]"
      >
        Skip to main content
      </a>

      {/* Full-Width Frosted Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 min-[1440px]:px-10 flex items-center justify-between gap-3">
          {/* Left: Brand + Primary Navigation (md+) */}
          <div className="flex items-center gap-4 lg:gap-6 min-w-0">
            <Link
              href="/today"
              title="OpportunityHub"
              className="flex items-center gap-2 shrink-0 rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--accent)] text-xs font-bold tracking-tight text-[var(--accent-fg)]">
                OH
              </span>
              <span className="hidden xl:inline text-sm font-semibold tracking-tight text-[var(--ink)]">
                OpportunityHub
              </span>
            </Link>

            {/* Mobile Page Title */}
            <span className="md:hidden truncate text-sm font-semibold tracking-tight text-[var(--ink)]">
              {pageTitle}
            </span>

            {/* Tablet & Desktop Horizontal Nav */}
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-1"
            >
              {PRIMARY_NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                const badge = getBadge(item.key);
                const showLabelClass = compactNav
                  ? active
                    ? "inline"
                    : "sr-only"
                  : active
                    ? "inline"
                    : "hidden lg:inline";

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    title={`${item.label} — ${item.caption} (${item.shortcut})`}
                    className={`group relative inline-flex h-9 items-center gap-2 rounded-[8px] px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      active
                        ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--status-matched-border)] font-semibold"
                        : "border border-transparent text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <NavIcon name={item.key} />
                    <span className={showLabelClass}>{item.label}</span>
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
          </div>

          {/* Right: Command Search, Deadline Bell, Help/View, Theme, Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                closeMenus();
                setMoreOpen(false);
                setPaletteOpen(true);
              }}
              aria-label="Quick search and navigation (Ctrl+K)"
              title="Quick search (Ctrl+K)"
              className="inline-flex h-10 md:h-9 items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-2.5 sm:px-3 text-xs text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <SearchIcon />
              <span className="hidden xl:inline text-left">Jump to...</span>
              <kbd className="hidden sm:inline-flex items-center rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
                Ctrl K
              </kbd>
            </button>

            {/* Deadline Bell */}
            <div ref={bellRef} className="relative">
              <button
                type="button"
                onClick={() => toggleMenu("bell")}
                aria-expanded={bellOpen}
                aria-label={`Deadline alerts (${urgentTotal})`}
                title="Upcoming deadlines"
                className="relative inline-flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <BellIcon />
                {urgentTotal > 0 ? (
                  <span className="absolute -top-1 -right-1 inline-flex min-w-[16px] h-4 items-center justify-center rounded-[6px] border border-[var(--status-closing-border)] bg-[var(--status-closing-bg)] px-1 font-mono tabular-nums text-[10px] font-semibold text-[var(--status-closing-fg)]">
                    {urgentTotal}
                  </span>
                ) : null}
              </button>

              {bellOpen ? (
                <div
                  role="dialog"
                  aria-label="Upcoming deadlines"
                  className="absolute right-0 top-12 md:top-11 z-50 w-72 sm:w-80 rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-3 shadow-[var(--shadow-overlay)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ink)]">
                      Closing within 7 days
                    </span>
                    <Link
                      href="/pipeline?kpi=closing_soon"
                      onClick={closeMenus}
                      className="text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  {urgentItems.length === 0 ? (
                    <p className="py-2 text-xs text-[var(--ink-muted)]">
                      No saved deadlines closing in the next 7 days.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--border)]">
                      {urgentItems.slice(0, 5).map((item) => (
                        <li key={item.id} className="py-2 first:pt-1 last:pb-1">
                          <Link
                            href={`/pipeline?open=${item.id}`}
                            onClick={closeMenus}
                            className="block rounded-[6px] px-1.5 py-1 hover:bg-[var(--surface-muted)] transition-colors"
                          >
                            <p className="truncate text-xs font-medium text-[var(--ink)]">
                              {item.title}
                            </p>
                            <p className="truncate text-[11px] font-mono tabular-nums text-[var(--status-closing-fg)]">
                              {item.organization} ·{" "}
                              {formatDateDisplay(item.deadline)}
                            </p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>

            {/* Help & View Preferences (Desktop/Tablet) */}
            <div ref={helpRef} className="relative hidden md:block">
              <button
                type="button"
                onClick={() => toggleMenu("help")}
                aria-expanded={helpOpen}
                aria-haspopup="menu"
                aria-label="Help and navigation preferences"
                title="Help & shortcuts"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <HelpIcon />
              </button>

              {helpOpen ? (
                <div
                  role="menu"
                  aria-label="Help and view options"
                  className="absolute right-0 top-11 z-50 w-64 rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-2 space-y-1 text-xs shadow-[var(--shadow-overlay)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={toggleCompactNav}
                    className="w-full flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <span>Compact top-bar icons</span>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      {compactNav ? "On" : "Off"}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={toggleLowData}
                    className="w-full flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <span>Low-data lite mode</span>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      {lowData ? "On" : "Off"}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenus();
                      triggerOnboardingReplay();
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <span>Replay getting-started guide</span>
                  </button>
                  <div className="border-t border-[var(--border)] pt-2 px-2.5 pb-1 space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      Quick shortcuts
                    </p>
                    <div className="flex justify-between text-[11px] text-[var(--ink-secondary)]">
                      <span>Command palette</span>
                      <kbd className="font-mono text-[var(--ink)]">Ctrl K</kbd>
                    </div>
                    <div className="flex justify-between text-[11px] text-[var(--ink-secondary)]">
                      <span>Go to Today / Discover</span>
                      <kbd className="font-mono text-[var(--ink)]">G T / D</kbd>
                    </div>
                    <div className="flex justify-between text-[11px] text-[var(--ink-secondary)]">
                      <span>Go to Pipeline / Sources</span>
                      <kbd className="font-mono text-[var(--ink)]">G P / S</kbd>
                    </div>
                    <div className="flex justify-between text-[11px] text-[var(--ink-secondary)]">
                      <span>Go to Advisor / Profile</span>
                      <kbd className="font-mono text-[var(--ink)]">G A / U</kbd>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
              }
              title={
                theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
              }
              className="hidden sm:inline-flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <ThemeIcon dark={theme === "dark"} />
            </button>

            {/* User Account Menu */}
            <div ref={userRef} className="relative">
              <button
                type="button"
                onClick={() => toggleMenu("user")}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-label={`${user.name} account menu`}
                title={`${user.name} · Profile & settings`}
                className={`inline-flex h-10 md:h-9 items-center gap-2 rounded-[8px] border px-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  pathname === "/profile"
                    ? "border-[var(--status-matched-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]"
                }`}
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent)]">
                  {userInitial}
                </span>
                <span className="hidden lg:inline max-w-[96px] truncate text-xs font-medium">
                  {user.name.split(/\s+/)[0]}
                </span>
              </button>

              {userMenuOpen ? (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="absolute right-0 top-12 md:top-11 z-50 w-56 rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 space-y-0.5 text-xs shadow-[var(--shadow-overlay)]"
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
                    onClick={closeMenus}
                    className="flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <NavIcon name="profile" />
                    <span>Profile &amp; Verification</span>
                  </Link>
                  <Link
                    href="/profile?tab=preferences"
                    role="menuitem"
                    onClick={closeMenus}
                    className="flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                  >
                    <NavIcon name="pipeline" />
                    <span>Email &amp; Gmail Settings</span>
                  </Link>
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

      {/* Full-Width Main Workspace */}
      <main id="workspace-main" className="flex-1 min-w-0">
        <div className="max-w-[1440px] mx-auto w-full px-4 pt-4 pb-[calc(64px+16px+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 md:pb-8 lg:p-8 min-[1440px]:p-10">
          {children}
        </div>
      </main>

      {/* Mobile 5-Item Bottom Tab Bar (<768px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {PRIMARY_NAV_ITEMS.filter((item) =>
            MOBILE_BAR_KEYS.includes(item.key)
          ).map((item) => {
            const active = pathname === item.href;
            const badge = getBadge(item.key);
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
                    <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-[16px] h-4 items-center justify-center rounded-[4px] border border-[var(--border)] bg-[var(--surface-muted)] px-1 font-mono tabular-nums text-[9px] font-semibold text-[var(--ink)]">
                      {badge}
                    </span>
                  ) : null}
                </span>
                <span className="truncate max-w-full leading-none">
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More navigation and settings"
            className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] min-w-0 rounded-[8px] px-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              pathname === "/sources" ||
              pathname === "/profile" ||
              pathname === "/command-center"
                ? "text-[var(--accent)] font-semibold"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            }`}
          >
            <NavIcon name="more" />
            <span className="truncate max-w-full leading-none">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Sheet */}
      <Drawer
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={user.name}
        subtitle={user.email}
      >
        <div className="space-y-2 text-sm">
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
            className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <NavIcon name="profile" />
            <span>Profile &amp; Verification</span>
          </Link>
          <Link
            href="/profile?tab=preferences"
            onClick={() => setMoreOpen(false)}
            className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <NavIcon name="pipeline" />
            <span>Email &amp; Gmail Settings</span>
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
            onClick={() => {
              setMoreOpen(false);
              setPaletteOpen(true);
            }}
            className="w-full flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <SearchIcon className="h-4 w-4 shrink-0" />
            <span>Quick search &amp; jump</span>
          </button>
          <button
            type="button"
            onClick={toggleLowData}
            className="w-full flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <span>Low-data lite mode</span>
            <span className="font-mono text-xs text-[var(--ink-muted)]">
              {lowData ? "On" : "Off"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              triggerOnboardingReplay();
            }}
            className="w-full flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
          >
            <HelpIcon />
            <span>Replay getting-started guide</span>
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

      {onboardingProgress ? (
        <FirstRunGuide
          progress={onboardingProgress}
          savedCount={pipelineCount}
          onboardingCompletedAt={onboardingCompletedAt}
        />
      ) : null}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onToggleTheme={toggleTheme}
        savedOpportunities={savedOpportunities}
      />
    </div>
  );
}
