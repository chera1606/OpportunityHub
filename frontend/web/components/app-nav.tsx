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
import { CommandPalette } from "@/components/ui/command-palette";

type NavKey =
  | "dashboard"
  | "sources"
  | "pipeline"
  | "command-center"
  | "chat"
  | "profile";
type OpenMenuKind = "bell" | "user" | null;

export interface UrgentNavDeadline {
  id: string;
  title: string;
  organization: string;
  deadline: string;
}

interface NavGroup {
  heading: string;
  items: Array<{
    key: NavKey;
    href: string;
    label: string;
    caption: string;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "Studio",
    items: [
      {
        key: "dashboard",
        href: "/dashboard",
        label: "Discover",
        caption: "Matched roles",
      },
      {
        key: "pipeline",
        href: "/pipeline",
        label: "Pipeline",
        caption: "Drafts & tracker",
      },
      {
        key: "command-center",
        href: "/command-center",
        label: "Application Command Center",
        caption: "Email & follow-ups",
      },
      {
        key: "sources",
        href: "/sources",
        label: "Job Sources",
        caption: "Feeds & Telegram",
      },
    ],
  },
  {
    heading: "Intelligence",
    items: [
      {
        key: "chat",
        href: "/chat",
        label: "AI Chat",
        caption: "Career advisor",
      },
      {
        key: "profile",
        href: "/profile",
        label: "Profile",
        caption: "CV & verification",
      },
    ],
  },
];

const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": { title: "Discover", subtitle: "Opportunity Studio" },
  "/pipeline": { title: "Pipeline", subtitle: "Application Launchpad" },
  "/command-center": {
    title: "Application Command Center",
    subtitle: "Communications & Follow-up Manager",
  },
  "/sources": { title: "Job Sources", subtitle: "Feed Network" },
  "/chat": { title: "AI Chat", subtitle: "Career Advisor" },
  "/profile": { title: "Profile", subtitle: "Evidence & Readiness" },
};

const PREF_EVENT = "oh:pref-change";

function subscribePref(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => { };
  window.addEventListener("storage", onChange);
  window.addEventListener(PREF_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PREF_EVENT, onChange);
  };
}

function readCollapsedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("oh:nav-collapsed") === "1";
}

function readThemeSnapshot(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.localStorage.getItem("oh:theme") === "dark" ? "dark" : "light";
}

function NavIcon({ name }: { name: NavKey }) {
  switch (name) {
    case "dashboard":
      return (
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.35-4.35" />
        </svg>
      );
    case "sources":
      return (
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 11a9 9 0 0 1 9 9" />
          <path d="M4 4a16 16 0 0 1 16 16" />
          <circle cx="5" cy="19" r="1" />
        </svg>
      );
    case "pipeline":
      return (
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="5" height="16" rx="1" />
          <rect x="10" y="4" width="5" height="11" rx="1" />
          <rect x="17" y="4" width="4" height="14" rx="1" />
        </svg>
      );
    case "command-center":
      return (
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      );
    case "chat":
      return (
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "profile":
      return (
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c1.5-4 14.5-4 16 0" />
        </svg>
      );
  }
}

export function AppNav({
  user,
  pipelineCount,
  activeSourcesCount,
  urgentDeadlinesCount = 0,
  urgentItems = [],
  children,
}: {
  user: AuthUser;
  pipelineCount: number;
  activeSourcesCount: number;
  urgentDeadlinesCount?: number;
  urgentItems?: UrgentNavDeadline[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const collapsed = useSyncExternalStore(
    subscribePref,
    readCollapsedSnapshot,
    () => false
  );
  const theme = useSyncExternalStore(
    subscribePref,
    readThemeSnapshot,
    () => "light"
  );

  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<{
    kind: OpenMenuKind;
    route: string;
  }>({ kind: null, route: pathname });

  const bellContainerRef = useRef<HTMLDivElement>(null);
  const userMenuContainerRef = useRef<HTMLDivElement>(null);

  const bellOpen = openMenu.route === pathname && openMenu.kind === "bell";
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
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        closeMenus();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        closeMenus();
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeMenus]);

  useEffect(() => {
    if (!bellOpen && !userMenuOpen) return;
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        bellOpen &&
        bellContainerRef.current &&
        !bellContainerRef.current.contains(target)
      ) {
        closeMenus();
      }
      if (
        userMenuOpen &&
        userMenuContainerRef.current &&
        !userMenuContainerRef.current.contains(target)
      ) {
        closeMenus();
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [bellOpen, userMenuOpen, closeMenus]);

  const toggleCollapsed = useCallback(() => {
    const next = !readCollapsedSnapshot();
    window.localStorage.setItem("oh:nav-collapsed", next ? "1" : "0");
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    const next = readThemeSnapshot() === "dark" ? "light" : "dark";
    window.localStorage.setItem("oh:theme", next);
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
  const routeMeta = ROUTE_META[pathname] ?? {
    title: "Workspace",
    subtitle: "OpportunityHub",
  };
  const nextUrgent = urgentItems[0] ?? null;

  return (
    <div className="min-h-[100dvh] flex bg-[var(--canvas)] text-[var(--ink)] overflow-x-clip">
      {/* Mobile Drawer Backdrop */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/45 lg:hidden transition-opacity duration-150"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* Studio Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-50 lg:sticky lg:top-0 lg:h-[100dvh] flex flex-col border-r border-[var(--border)] bg-[var(--surface)] transition-[width,transform] duration-150 ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          } ${collapsed ? "w-[280px] lg:w-[72px]" : "w-[280px] lg:w-[248px]"}`}
      >
        {/* Brand + Collapse Header */}
        <div
          className={`h-14 border-b border-[var(--border)] flex items-center shrink-0 ${collapsed
            ? "px-3 lg:justify-center justify-between"
            : "px-4 justify-between gap-2"
            }`}
        >
          <Link
            href="/dashboard"
            onClick={() => setMobileOpen(false)}
            title="OpportunityHub"
            className={`flex items-center gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[8px] ${collapsed ? "lg:hidden" : ""
              }`}
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--accent)] text-xs font-bold tracking-tight text-[var(--accent-fg)]">
              OH
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold tracking-tight text-[var(--ink)]">
                OpportunityHub
              </span>
              <span className="block truncate text-[10px] font-medium text-[var(--ink-muted)]">
                Career Intelligence
              </span>
            </span>
          </Link>

          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M9 3v18" />
              {collapsed ? (
                <path d="m14 9 3 3-3 3" />
              ) : (
                <path d="m16 9-3 3 3 3" />
              )}
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading} className="space-y-1.5">
              <p
                className={`px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] ${collapsed ? "lg:hidden" : ""
                  }`}
              >
                {group.heading}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = pathname === item.href;
                  const badge = getBadge(item.key);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={`${item.label} — ${item.caption}`}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`group relative flex items-center rounded-[8px] px-2.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${collapsed
                        ? "lg:justify-center lg:px-0 lg:h-10"
                        : "justify-between gap-2.5"
                        } ${active
                          ? "bg-[var(--accent-soft)] text-[var(--ink)] border border-[var(--status-matched-border)]"
                          : "border border-transparent text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                        }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] ${active
                            ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                            : "bg-[var(--surface-muted)] text-[var(--ink-secondary)] group-hover:text-[var(--ink)]"
                            }`}
                        >
                          <NavIcon name={item.key} />
                        </span>
                        <span
                          className={
                            collapsed ? "lg:hidden min-w-0" : "min-w-0"
                          }
                        >
                          <span className="block truncate text-[13px] font-medium leading-tight">
                            {item.label}
                          </span>
                          <span className="block truncate text-[10px] text-[var(--ink-muted)]">
                            {item.caption}
                          </span>
                        </span>
                      </span>

                      {badge !== null ? (
                        <span
                          className={`font-mono tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded-[6px] ${active
                            ? "bg-[var(--surface)] text-[var(--accent)]"
                            : "bg-[var(--surface-muted)] text-[var(--ink-secondary)]"
                            } ${collapsed ? "lg:hidden" : ""}`}
                        >
                          {badge}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Urgent Deadline Spotlight Card inside Sidebar */}
          {urgentTotal > 0 && !collapsed ? (
            <div className="pt-1">
              <Link
                href={
                  nextUrgent
                    ? `/pipeline?open=${encodeURIComponent(nextUrgent.id)}`
                    : "/pipeline?kpi=closing_soon"
                }
                onClick={() => setMobileOpen(false)}
                className="block rounded-[8px] border border-[var(--status-closing-border)] bg-[var(--status-closing-bg)] p-3 space-y-1 text-xs hover:opacity-90 transition-opacity"
              >
                <div className="flex items-center justify-between gap-2 text-[var(--status-closing-fg)] font-semibold">
                  <span>Closing within 7d</span>
                  <span className="tabular-mono rounded-[4px] bg-[var(--surface)] px-1.5 py-0.5 text-[10px]">
                    {urgentTotal}
                  </span>
                </div>
                {nextUrgent ? (
                  <p className="truncate text-[11px] text-[var(--status-closing-fg)]">
                    Next: {nextUrgent.title}
                  </p>
                ) : null}
              </Link>
            </div>
          ) : null}
        </nav>

        {/* Sidebar Account Dock */}
        <div
          ref={userMenuContainerRef}
          className="relative border-t border-[var(--border)] p-3 shrink-0"
        >
          {userMenuOpen ? (
            <div
              role="menu"
              aria-label="Account menu"
              className={`absolute z-50 rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 space-y-0.5 text-xs shadow-[var(--shadow-overlay)] ${collapsed
                ? "left-full bottom-3 ml-2 w-56"
                : "left-3 right-3 bottom-full mb-2"
                }`}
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
                onClick={() => {
                  closeMenus();
                  setMobileOpen(false);
                }}
                className="flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-[var(--ink)] hover:bg-[var(--surface-muted)]"
              >
                <NavIcon name="profile" />
                <span>Profile &amp; Verification</span>
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={toggleTheme}
                className="w-full flex items-center justify-between gap-2 rounded-[6px] px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--surface-muted)]"
              >
                <span className="flex items-center gap-2">
                  <svg
                    className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    {theme === "dark" ? (
                      <>
                        <circle cx="12" cy="12" r="4" />
                        <path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2m-4.34-5.66-1.41 1.41M6.34 17.66l-1.41 1.41" />
                      </>
                    ) : (
                      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                    )}
                  </svg>
                  <span>Appearance</span>
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  {theme === "dark" ? "Dark" : "Light"}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
                className="w-full flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-[var(--status-missing-fg)] hover:bg-[var(--status-missing-bg)] disabled:opacity-50"
              >
                <svg
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" x2="9" y1="12" y2="12" />
                </svg>
                <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => toggleMenu("user")}
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
            title={`${user.name} · Account & settings`}
            className={`w-full flex items-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${collapsed ? "lg:justify-center lg:p-1.5" : "gap-2.5"
              }`}
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">
              {userInitial}
            </span>
            <div
              className={
                collapsed ? "lg:hidden min-w-0 flex-1" : "min-w-0 flex-1"
              }
            >
              <p className="truncate text-xs font-semibold text-[var(--ink)]">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-[var(--ink-muted)]">
                {user.email}
              </p>
            </div>
            <svg
              className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] ${collapsed ? "lg:hidden" : ""
                }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m7 15 5 5 5-5" />
              <path d="m7 9 5-5 5 5" />
            </svg>
          </button>
        </div>
      </aside>

      {/* Main Content Area + Clean Frosted Studio Top Navbar */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
          <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 min-[1440px]:px-10 flex items-center justify-between gap-2 sm:gap-4">
            {/* Left: Mobile Drawer Trigger + Context OR Desktop Studio Context */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="4" x2="20" y1="6" y2="6" />
                  <line x1="4" x2="20" y1="12" y2="12" />
                  <line x1="4" x2="20" y1="18" y2="18" />
                </svg>
              </button>

              <Link
                href="/dashboard"
                className="lg:hidden flex items-center gap-2 text-sm font-semibold tracking-tight text-[var(--ink)] min-w-0"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-[var(--accent)] text-[10px] font-bold text-[var(--accent-fg)]">
                  OH
                </span>
                <span className="truncate">{routeMeta.title}</span>
              </Link>

              <div className="hidden lg:flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-[4px] bg-[var(--accent)]"
                />
                <span className="text-xs font-semibold text-[var(--ink)]">
                  {routeMeta.title}
                </span>
                <span className="text-xs text-[var(--ink-muted)]">/</span>
                <span className="text-xs text-[var(--ink-secondary)]">
                  {routeMeta.subtitle}
                </span>
              </div>
            </div>

            {/* Right: Studio Command Bar + Notifications Bell + Theme Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  closeMenus();
                  setPaletteOpen(true);
                }}
                aria-label="Quick search and navigation (Ctrl+K)"
                className="inline-flex h-11 lg:h-9 items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 text-xs text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <svg
                  className="h-3.5 w-3.5 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.35-4.35" />
                </svg>
                <span className="hidden sm:inline sm:w-36 md:w-44 text-left truncate">
                  Jump to page or action...
                </span>
                <kbd className="hidden sm:inline-flex items-center rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
                  Ctrl K
                </kbd>
              </button>

              <div ref={bellContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => toggleMenu("bell")}
                  aria-expanded={bellOpen}
                  aria-label={`Deadline alerts (${urgentTotal})`}
                  title="Upcoming deadlines"
                  className="relative inline-flex h-11 w-11 lg:h-9 lg:w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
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
                    className="absolute right-0 top-12 lg:top-11 z-50 w-72 sm:w-80 rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-4 space-y-3 shadow-[var(--shadow-overlay)]"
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

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  theme === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
                }
                title={
                  theme === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
                }
                className="inline-flex h-11 w-11 lg:h-9 lg:w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {theme === "dark" ? (
                    <>
                      <circle cx="12" cy="12" r="4" />
                      <path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2m-4.34-5.66-1.41 1.41M6.34 17.66l-1.41 1.41" />
                    </>
                  ) : (
                    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                  )}
                </svg>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <div className="max-w-[1440px] mx-auto w-full px-4 pt-4 pb-[calc(64px+16px+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 lg:p-8 min-[1440px]:p-10">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile & Tablet Bottom Tab Bar (<1024px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-6 h-16 px-1">
          {NAV_GROUPS.flatMap((group) => group.items).map((item) => {
            const active = pathname === item.href;
            const badge = getBadge(item.key);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] min-w-0 rounded-[8px] px-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${active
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
                  {item.key === "dashboard"
                    ? "Discover"
                    : item.key === "sources"
                      ? "Sources"
                      : item.key === "command-center"
                        ? "Command"
                        : item.key === "chat"
                          ? "Chat"
                          : item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onToggleTheme={toggleTheme}
      />
    </div>
  );
}
