"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HomeThemeToggle } from "@/components/home/theme-toggle";

export function HomeMobileMenu({
  isSignedIn,
  primaryHref,
  primaryLabel,
}: {
  isSignedIn: boolean;
  primaryHref: string;
  primaryLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  function close() {
    setOpen(false);
  }

  return (
    <div className="md:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls="home-mobile-nav-panel"
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--border-strong)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {open ? (
            <>
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </>
          ) : (
            <>
              <path d="M4 7h16" />
              <path d="M4 12h16" />
              <path d="M4 17h16" />
            </>
          )}
        </svg>
      </button>

      {open ? (
        <div
          id="home-mobile-nav-panel"
          ref={panelRef}
          role="dialog"
          aria-label="Mobile navigation"
          className="fixed inset-x-0 top-16 z-40 border-b border-[var(--border-strong)] bg-[var(--surface)] px-5 py-4 shadow-[var(--shadow-overlay)] space-y-3"
        >
          <nav aria-label="Mobile sections" className="flex flex-col space-y-1">
            <a
              href="#how-it-works"
              onClick={close}
              className="min-h-[44px] flex items-center rounded-[8px] px-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
            >
              How it works
            </a>
            <a
              href="#features"
              onClick={close}
              className="min-h-[44px] flex items-center rounded-[8px] px-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
            >
              Features
            </a>
            <a
              href="#faq"
              onClick={close}
              className="min-h-[44px] flex items-center rounded-[8px] px-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
            >
              FAQ
            </a>
          </nav>

          <div className="border-t border-[var(--border)] pt-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <HomeThemeToggle />
              <span className="text-xs text-[var(--ink-secondary)]">Theme</span>
            </div>

            <div className="flex items-center gap-2">
              {!isSignedIn ? (
                <Link
                  href="/login"
                  onClick={close}
                  className="min-h-[44px] inline-flex items-center rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                >
                  Sign in
                </Link>
              ) : null}
              <Link
                href={primaryHref}
                onClick={close}
                className="min-h-[44px] inline-flex items-center rounded-[8px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
              >
                {primaryLabel}
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
