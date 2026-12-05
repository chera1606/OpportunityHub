"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/api-browser";
import type { AuthUser } from "@/lib/auth/session";

type NavKey = "dashboard" | "sources" | "pipeline" | "chat" | "profile";

interface NavItem {
  key: NavKey;
  href: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", href: "/dashboard", label: "Discover" },
  { key: "sources", href: "/sources", label: "Job Sources" },
  { key: "pipeline", href: "/pipeline", label: "Pipeline" },
  { key: "chat", href: "/chat", label: "AI Chat" },
  { key: "profile", href: "/profile", label: "Profile" },
];

function NavIcon({ name }: { name: NavKey }) {
  switch (name) {
    case "dashboard":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.35-4.35" />
        </svg>
      );
    case "sources":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M3.6 9h16.8M3.6 15h16.8" />
          <path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18" />
        </svg>
      );
    case "pipeline":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="5" height="16" rx="1" />
          <rect x="10" y="4" width="5" height="12" rx="1" />
          <rect x="17" y="4" width="4" height="8" rx="1" />
        </svg>
      );
    case "chat":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "profile":
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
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
  children,
}: {
  user: AuthUser;
  pipelineCount: number;
  activeSourcesCount: number;
  urgentDeadlinesCount?: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
      setLoggingOut(false);
    }
  }

  function getBadge(key: NavKey): number | null {
    if (key === "pipeline" && pipelineCount > 0) {
      return pipelineCount;
    }
    if (key === "sources" && activeSourcesCount > 0) {
      return activeSourcesCount;
    }
    return null;
  }

  const userInitial = (user.name || user.email || "U").slice(0, 1).toUpperCase();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      <header className="lg:hidden sticky top-0 z-30 h-14 border-b border-slate-200 bg-white px-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            {mobileOpen ? "Close" : "Menu"}
          </button>
          <Link href="/dashboard" className="text-sm font-bold tracking-tight text-slate-900">
            OpportunityHub
          </Link>
        </div>
        {urgentDeadlinesCount > 0 ? (
          <Link
            href="/pipeline"
            className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800"
          >
            {urgentDeadlinesCount} due soon
          </Link>
        ) : (
          <span className="text-xs text-slate-600 truncate max-w-[140px]">
            {user.name}
          </span>
        )}
      </header>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-50 lg:sticky lg:top-0 lg:h-screen flex flex-col border-r border-slate-200 bg-white transition-all duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } ${collapsed ? "w-64 lg:w-[68px]" : "w-64"}`}
      >
        <div className="h-16 border-b border-slate-200 px-3.5 flex items-center justify-between gap-2">
          {!collapsed ? (
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 font-bold tracking-tight text-slate-900 truncate"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
                OH
              </span>
              <span className="text-sm">OpportunityHub</span>
            </Link>
          ) : (
            <Link
              href="/dashboard"
              title="OpportunityHub"
              className="mx-auto inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white"
            >
              OH
            </Link>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-xs text-slate-600 hover:bg-slate-100"
          >
            {collapsed ? ">" : "<"}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const badge = getBadge(item.key);

            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <NavIcon name={item.key} />
                  <span className={collapsed ? "lg:hidden truncate" : "truncate"}>
                    {item.label}
                  </span>
                </span>
                {badge !== null ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      active
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-100 text-slate-600"
                    } ${collapsed ? "lg:hidden" : ""}`}
                  >
                    {badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
          {urgentDeadlinesCount > 0 && !collapsed ? (
            <Link
              href="/pipeline"
              className="mt-2 block rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              {urgentDeadlinesCount}{" "}
              {urgentDeadlinesCount === 1 ? "deadline" : "deadlines"} within 7
              days
            </Link>
          ) : null}
        </nav>

        <div className="border-t border-slate-200 p-3 space-y-2">
          <div
            className={`flex items-center gap-2.5 rounded-lg bg-slate-50 p-2 ${
              collapsed ? "lg:justify-center" : ""
            }`}
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
              {userInitial}
            </span>
            <div className={collapsed ? "lg:hidden min-w-0" : "min-w-0"}>
              <p className="truncate text-xs font-semibold text-slate-900">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-slate-500">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Sign Out"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <span className={collapsed ? "lg:hidden" : ""}>
              {loggingOut ? "Signing out..." : "Sign Out"}
            </span>
            {collapsed ? <span className="hidden lg:inline">Out</span> : null}
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7">
          {children}
        </div>
      </main>
    </div>
  );
}
