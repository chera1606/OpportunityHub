"use client";

import { useEffect, useSyncExternalStore } from "react";

const PREF_EVENT = "oh:pref-change";

function subscribeTheme(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(PREF_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PREF_EVENT, onChange);
  };
}

function readThemeSnapshot(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.localStorage.getItem("oh:theme") === "dark" ? "dark" : "light";
}

export function HomeThemeToggle({
  variant = "default",
}: {
  variant?: "default" | "ink";
}) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    readThemeSnapshot,
    () => "light"
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  function toggleTheme() {
    const next = readThemeSnapshot() === "dark" ? "light" : "dark";
    window.localStorage.setItem("oh:theme", next);
    window.dispatchEvent(new Event(PREF_EVENT));
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      className={`inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-[8px] border transition-colors focus-visible:outline-none focus-visible:ring-2 ${
        variant === "ink"
          ? "border-[var(--ink-panel-frame)] bg-transparent text-[var(--ink-panel-fg)] hover:bg-white/10 focus-visible:ring-[var(--ink-panel-fg)]"
          : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] focus-visible:ring-[var(--accent)]"
      }`}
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
  );
}
