"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type { JobSourceDto } from "@/lib/services/source-service";
import { detectCustomSourceUrl } from "@/lib/source-helpers";
import { Button } from "@/components/ui/button";
import { InlineStatus } from "@/components/ui/inline-status";
import { Switch } from "@/components/ui/switch";
import { UI_TEXTAREA_CLASS } from "@/components/ui/form-field";
import { HomeThemeToggle } from "@/components/home/theme-toggle";

const KIND_LABELS: Record<string, string> = {
  builtin: "Board",
  telegram: "Telegram",
  rss: "RSS",
  webpage: "Web",
};

const SOURCE_DESCRIPTIONS: Record<string, string> = {
  Arbeitnow: "Searches European & global remote engineering and product roles.",
  Himalayas: "Searches curated remote-first startups with clear timezone & pay bands.",
  Remotive: "Searches vetted remote software, design, and operations postings.",
  "The Muse": "Searches early-career internships, fellowships, and company boards.",
  RemoteOK: "Searches global remote developer, data, and creative jobs.",
  Jobicy: "Searches remote full-time and entry-level roles worldwide.",
  WeWorkRemotely: "Searches remote engineering, design, and support roles.",
  GitHubJobs: "Searches open technical and engineering opportunities.",
};

export function LaunchpadStep({
  firstName,
  fullName,
  targetRole,
  availability,
  initialSources,
  onBackToBuilder,
  onSkipToHub,
  onSearchBoards,
  onCheckJob,
}: {
  firstName: string;
  fullName?: string;
  targetRole: string;
  availability?: string;
  initialSources: JobSourceDto[];
  onBackToBuilder: () => void;
  onSkipToHub: () => void;
  onSearchBoards: (query: string) => void;
  onCheckJob: (payload: { url: string; rawText: string }) => void;
}) {
  const router = useRouter();
  const [sources, setSources] = useState<JobSourceDto[]>(initialSources);
  const [mode, setMode] = useState<"search" | "paste">("search");
  const [query, setQuery] = useState(targetRole);
  const [editingFocus, setEditingFocus] = useState(false);
  const [pasteInput, setPasteInput] = useState("");
  const [newSourceUrl, setNewSourceUrl] = useState("");
  const [addingSource, setAddingSource] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeCount = sources.filter((s) => s.enabled).length;

  async function handleToggleSource(src: JobSourceDto) {
    setErrorMsg(null);
    setTogglingId(src.id);
    try {
      const res = await apiFetch<{ source: JobSourceDto }>(
        `/api/sources/${encodeURIComponent(src.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ enabled: !src.enabled }),
        }
      );
      setSources((prev) =>
        prev.map((item) => (item.id === src.id ? res.source : item))
      );
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not update source."
      );
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDeleteSource(src: JobSourceDto) {
    setErrorMsg(null);
    setDeletingId(src.id);
    try {
      await apiFetch(`/api/sources/${encodeURIComponent(src.id)}`, {
        method: "DELETE",
      });
      setSources((prev) => prev.filter((item) => item.id !== src.id));
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not remove source."
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleAddSource(e: FormEvent) {
    e.preventDefault();
    const raw = newSourceUrl.trim();
    if (!raw) return;
    setErrorMsg(null);

    const detected = detectCustomSourceUrl(raw);
    if (detected.kind === "empty" || detected.kind === "unsupported") {
      setErrorMsg(
        detected.helperText ||
          "Enter a valid link, RSS feed, or Telegram channel (e.g. @afriwork or https://...)."
      );
      return;
    }

    setAddingSource(true);
    try {
      const res = await apiFetch<{ source: JobSourceDto }>("/api/sources", {
        method: "POST",
        body: JSON.stringify({
          name: detected.suggestedName,
          kind: detected.apiKind,
          url: raw,
        }),
      });
      setSources((prev) => [...prev, res.source]);
      setNewSourceUrl("");
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not add that source."
      );
    } finally {
      setAddingSource(false);
    }
  }

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  function handleSubmitPrimary(e: FormEvent) {
    e.preventDefault();
    if (mode === "search") {
      onSearchBoards(query.trim());
      return;
    }
    const trimmed = pasteInput.trim();
    if (!trimmed) return;
    const looksLikeUrl = /^https?:\/\/\S+$/i.test(trimmed);
    onCheckJob({
      url: looksLikeUrl ? trimmed : "",
      rawText: looksLikeUrl ? "" : trimmed,
    });
  }

  return (
    <div
      className="min-h-[100dvh] flex flex-col justify-start lg:justify-center bg-[var(--canvas)] text-[var(--ink)] px-4 sm:px-8 py-5 sm:py-8"
      style={{
        backgroundImage:
          "linear-gradient(to right, var(--grid-hairline) 1px, transparent 1px), linear-gradient(to bottom, var(--grid-hairline) 1px, transparent 1px)",
        backgroundSize: "32px 32px",
      }}
    >
      <div className="w-full max-w-5xl mx-auto space-y-6">
        {/* Top Bar + 3-Step Pill Stepper */}
        <header className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBackToBuilder}
              className="text-xs font-medium text-[var(--accent)] hover:underline rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              ← Back to record
            </button>

            <ol
              aria-label="Setup progress"
              className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em]"
            >
              <li className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2.5 py-1 text-[var(--status-matched-fg)]">
                1. Intro ✓
              </li>
              <li aria-hidden="true" className="text-[var(--ink-muted)]">→</li>
              <li className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2.5 py-1 text-[var(--status-matched-fg)]">
                2. Record ✓
              </li>
              <li aria-hidden="true" className="text-[var(--ink-muted)]">→</li>
              <li className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[var(--ink)]">
                3. Search &amp; sources
              </li>
            </ol>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onSkipToHub}
                className="min-h-[36px] rounded-[6px] px-2 text-xs text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
              >
                Skip to my hub →
              </button>
              <HomeThemeToggle />
            </div>
          </div>

          <div className="space-y-1.5 max-w-2xl">
            <h1 className="font-serif-display text-2xl sm:text-[42px] leading-[1.08] tracking-tight text-[var(--ink)]">
              Start with one job{firstName ? `, ${firstName}` : ""}.
            </h1>
            <p className="text-sm text-[var(--ink-secondary)] text-pretty">
              Search across your active job boards or paste a link or message you were forwarded. Everything is checked against the record you just confirmed.
            </p>
          </div>
        </header>

        {errorMsg ? <InlineStatus variant="error" message={errorMsg} /> : null}

        {/* Equal-Height 2-Column Split: Search/Paste (Left) + Sources Manager (Right) */}
        <div className="grid gap-6 lg:grid-cols-2 items-stretch">
          {/* LEFT: Search Boards or Paste URL / Text */}
          <form
            onSubmit={handleSubmitPrimary}
            className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 shadow-[var(--shadow-card)]"
          >
            <div className="space-y-5">
              <div
                role="tablist"
                aria-label="Job search mode"
                className="grid grid-cols-2 gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-1 text-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "search"}
                  onClick={() => setMode("search")}
                  className={`min-h-[38px] rounded-[8px] font-semibold transition-colors ${
                    mode === "search"
                      ? "bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)] shadow-xs"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  Search boards
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "paste"}
                  onClick={() => setMode("paste")}
                  className={`min-h-[38px] rounded-[8px] font-semibold transition-colors ${
                    mode === "paste"
                      ? "bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)] shadow-xs"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  Paste link or post
                </button>
              </div>

              {mode === "search" ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="font-serif-display text-2xl leading-tight text-[var(--ink)]">
                      Scan your active sources
                    </h2>
                    <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                      We&apos;ll check{" "}
                      <strong className="font-semibold text-[var(--ink)]">
                        {activeCount} active {activeCount === 1 ? "source" : "sources"}
                      </strong>{" "}
                      against your confirmed record and show the exact sentence proof for every matching role.
                    </p>
                  </div>

                  {/* Confirmed Candidate Summary Card */}
                  <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] divide-y divide-[var(--border)] text-xs">
                    <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                        Candidate
                      </span>
                      <span className="font-medium text-[var(--ink)] truncate">
                        {fullName?.trim() || firstName || "Your profile"}
                      </span>
                    </div>

                    <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                      <label
                        htmlFor="launchpad-role-query"
                        className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)] shrink-0"
                      >
                        Focus
                      </label>
                      {editingFocus ? (
                        <input
                          id="launchpad-role-query"
                          type="text"
                          autoFocus
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          onBlur={() => setEditingFocus(false)}
                          placeholder="e.g. Software Engineering Intern"
                          className="w-full max-w-[230px] text-right bg-transparent border-b border-[var(--accent)] py-0.5 text-xs font-medium text-[var(--ink)] focus:outline-none"
                        />
                      ) : (
                        <button
                          id="launchpad-role-query"
                          type="button"
                          onClick={() => setEditingFocus(true)}
                          title="Click to edit search focus"
                          className="font-medium text-[var(--ink)] hover:text-[var(--accent)] truncate text-right"
                        >
                          {query.trim() || "All matching roles"}
                        </button>
                      )}
                    </div>

                    <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                        Availability
                      </span>
                      <span className="font-medium text-[var(--ink)] truncate">
                        {availability?.trim() || "Confirmed record"}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <label
                    htmlFor="launchpad-paste-job"
                    className="block text-xs font-medium text-[var(--ink)]"
                  >
                    Job URL or pasted Telegram / LinkedIn post
                  </label>
                  <textarea
                    id="launchpad-paste-job"
                    rows={5}
                    value={pasteInput}
                    onChange={(e) => setPasteInput(e.target.value)}
                    placeholder="https://... or paste the full job announcement here"
                    className={UI_TEXTAREA_CLASS}
                  />
                  <p className="text-xs text-[var(--ink-secondary)]">
                    We&apos;ll read it line by line and check whether you qualify before you spend time applying.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={
                  mode === "search"
                    ? activeCount === 0
                    : !pasteInput.trim()
                }
                className="group w-full min-h-[48px] px-5 rounded-[10px] text-sm font-semibold tracking-[0.01em] border border-white/15 shadow-[0_6px_18px_-4px_color-mix(in_srgb,var(--accent)_45%,transparent)] hover:shadow-[0_10px_24px_-4px_color-mix(in_srgb,var(--accent)_55%,transparent)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-all duration-150 inline-flex items-center justify-between gap-3"
              >
                {mode === "search" ? (
                  <>
                    <span className="inline-flex items-center gap-2.5">
                      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-current" />
                      </span>
                      <svg
                        className="h-4 w-4 shrink-0"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <circle cx="11" cy="11" r="8" />
                        <path d="m21 21-4.3-4.3" />
                      </svg>
                      <span>Search matching jobs</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center justify-center rounded-[6px] bg-white/15 px-2 py-0.5 text-xs font-semibold transition-transform duration-150 group-hover:translate-x-0.5"
                    >
                      Start →
                    </span>
                  </>
                ) : (
                  <>
                    <span>Check this job</span>
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center justify-center rounded-[6px] bg-white/15 px-2 py-0.5 text-xs font-semibold transition-transform duration-150 group-hover:translate-x-0.5"
                    >
                      Analyze →
                    </span>
                  </>
                )}
              </Button>
              {mode === "search" && activeCount === 0 ? (
                <span className="text-xs text-[var(--status-missing-fg)]">
                  Enable at least one source below to search.
                </span>
              ) : (
                <span className="text-[11px] text-[var(--ink-muted)] text-center">
                  {mode === "search"
                    ? `Click above to scan ${activeCount} ${activeCount === 1 ? "source" : "sources"} for matching roles`
                    : "Click above to check your fit against this posting"}
                </span>
              )}
            </div>
          </form>

          {/* RIGHT: Dark Forest-Green Sources Panel (Equal height + scrollable) */}
          <div className="relative min-w-0">
            <aside
              aria-label="Your job sources"
              className="lg:absolute lg:inset-0 rounded-[12px] border border-[var(--ink-panel-frame)] bg-[var(--ink-panel)] text-[var(--ink-panel-fg)] p-5 sm:p-6 flex flex-col gap-4 shadow-[var(--shadow-overlay)]"
            >
              <div className="shrink-0 space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-panel-matched)]">
                      Where we&apos;ll look
                    </p>
                    <h2 className="font-serif-display text-2xl leading-tight text-[var(--ink-panel-fg)]">
                      {activeCount} of {sources.length} sources active
                    </h2>
                  </div>
                  <span className="rounded-[6px] border border-white/15 bg-white/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-panel-fg)] shrink-0">
                    Toggle or add
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--ink-panel-muted)]">
                  These are the live job boards, channels, and feeds your agent searches from to find matching roles. Toggle any source on or off.
                </p>
              </div>

              <ul className="flex-1 min-h-0 max-h-[340px] lg:max-h-none overflow-y-auto divide-y divide-white/10 pr-1">
                {sources.map((src) => {
                  const desc =
                    SOURCE_DESCRIPTIONS[src.name] ||
                    `Monitors ${KIND_LABELS[src.kind] ?? src.kind} postings for matching opportunities.`;
                  return (
                    <li
                      key={src.id}
                      className="py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-semibold truncate ${
                              src.enabled
                                ? "text-[var(--ink-panel-fg)]"
                                : "text-[var(--ink-panel-muted)] line-through"
                            }`}
                          >
                            {src.name}
                          </span>
                          <span className="rounded-[6px] border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-panel-fg)] shrink-0">
                            {KIND_LABELS[src.kind] ?? src.kind}
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug text-[var(--ink-panel-muted)] line-clamp-2">
                          {desc}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Switch
                          checked={src.enabled}
                          disabled={togglingId === src.id}
                          onChange={() => void handleToggleSource(src)}
                          label={`Toggle ${src.name}`}
                        />
                        {src.kind !== "builtin" ? (
                          <button
                            type="button"
                            disabled={deletingId === src.id}
                            onClick={() => void handleDeleteSource(src)}
                            aria-label={`Remove ${src.name}`}
                            className="h-7 w-7 inline-flex items-center justify-center rounded-[6px] text-[var(--ink-panel-muted)] hover:bg-white/10 hover:text-[var(--ink-panel-fg)]"
                          >
                            ×
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Add Custom Source (Telegram / RSS / Web) */}
              <form onSubmit={(e) => void handleAddSource(e)} className="shrink-0 space-y-2 pt-1 border-t border-white/10">
                <label
                  htmlFor="launchpad-add-source"
                  className="block text-[11px] font-medium text-[var(--ink-panel-fg)]"
                >
                  + Add a Telegram channel, RSS feed, or job site
                </label>
                <div className="flex gap-2">
                  <input
                    id="launchpad-add-source"
                    type="text"
                    value={newSourceUrl}
                    onChange={(e) => setNewSourceUrl(e.target.value)}
                    placeholder="@afriwork or https://..."
                    className="flex-1 min-w-0 rounded-[8px] border border-white/15 bg-white/10 px-3 py-2 text-xs text-[var(--ink-panel-fg)] placeholder:text-[var(--ink-panel-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ink-panel-fg)]"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={addingSource || !newSourceUrl.trim()}
                    className="min-h-[38px] bg-white/15 text-[var(--ink-panel-fg)] border-white/20 hover:bg-white/25 shrink-0"
                  >
                    {addingSource ? "Adding..." : "Add"}
                  </Button>
                </div>
              </form>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
