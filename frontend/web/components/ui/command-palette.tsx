"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { UI_INPUT_CLASS } from "@/components/ui/form-field";

export interface CommandPaletteAction {
  id: string;
  label: string;
  hint: string;
  href?: string;
  onSelect?: () => void;
}

export interface CommandPaletteOpportunity {
  id: string;
  title: string;
  organization: string;
  status: string;
}

export interface CommandPaletteSource {
  id: string;
  name: string;
  kind: string;
  enabled: boolean;
}

export function CommandPalette({
  open,
  onClose,
  onToggleTheme,
  savedOpportunities = [],
  sources = [],
}: {
  open: boolean;
  onClose: () => void;
  onToggleTheme: () => void;
  savedOpportunities?: CommandPaletteOpportunity[];
  sources?: CommandPaletteSource[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const actions = useMemo<CommandPaletteAction[]>(
    () => [
      {
        id: "today",
        label: "Go to Today briefing",
        hint: "/today",
        href: "/today",
      },
      {
        id: "discover",
        label: "Go to Discover matches",
        hint: "/dashboard",
        href: "/dashboard",
      },
      {
        id: "sources",
        label: "Manage or add job sources",
        hint: "/sources",
        href: "/sources",
      },
      {
        id: "pipeline",
        label: "Open Pipeline & add opportunity",
        hint: "/pipeline",
        href: "/pipeline",
      },
      {
        id: "replies",
        label: "Employer replies inbox",
        hint: "/replies",
        href: "/replies",
      },
      {
        id: "gmail-settings",
        label: "Email intake setup",
        hint: "/replies?view=setup",
        href: "/replies?view=setup",
      },
      {
        id: "chat",
        label: "Ask AI Career Advisor",
        hint: "/chat",
        href: "/chat",
      },
      {
        id: "profile",
        label: "Edit Profile, CV & Evidence",
        hint: "/profile",
        href: "/profile",
      },
      {
        id: "theme",
        label: "Toggle Light / Dark theme",
        hint: "Appearance",
        onSelect: onToggleTheme,
      },
      ...savedOpportunities.slice(0, 8).map((opp) => ({
        id: `opp-${opp.id}`,
        label: `${opp.title} — ${opp.organization}`,
        hint: `Pipeline · ${opp.status}`,
        href: `/pipeline?open=${encodeURIComponent(opp.id)}`,
      })),
      ...sources.slice(0, 6).map((src) => ({
        id: `src-${src.id}`,
        label: `Source: ${src.name}`,
        hint: `${src.kind.toUpperCase()} · ${src.enabled ? "Active" : "Paused"}`,
        href: "/sources",
      })),
    ],
    [onToggleTheme, savedOpportunities, sources]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const clampedIndex =
    filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  function executeAction(action: CommandPaletteAction) {
    onClose();
    setQuery("");
    if (action.href) {
      router.push(action.href);
    } else if (action.onSelect) {
      action.onSelect();
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filtered[clampedIndex];
      if (target) executeAction(target);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-4 pt-20"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="global-cmd-search"
            className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]"
          >
            Quick actions
          </label>
          <span className="font-mono text-[11px] text-[var(--ink-muted)]">
            Esc to close
          </span>
        </div>

        <input
          id="global-cmd-search"
          type="text"
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Type a destination or command..."
          className={UI_INPUT_CLASS}
        />

        {filtered.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
            No matching commands.
          </p>
        ) : (
          <ul role="listbox" className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-[8px] overflow-hidden">
            {filtered.map((action, idx) => {
              const selected = idx === clampedIndex;
              return (
                <li key={action.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeAction(action)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors ${
                      selected
                        ? "bg-[var(--surface-muted)] text-[var(--ink)] font-medium"
                        : "bg-[var(--surface)] text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
                    }`}
                  >
                    <span>{action.label}</span>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      {action.hint}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
