"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type { JobSourceDto } from "@/lib/services/source-service";
import type { CollectionReport } from "@/lib/types/ai";
import {
  detectCustomSourceUrl,
  formatFriendlySourceError,
  formatSourceHost,
  loadLastSourceHealth,
  saveLastSourceErrors,
  type StoredSourceHealth,
} from "@/lib/source-helpers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Drawer } from "@/components/ui/drawer";
import {
  FormField,
  UI_INPUT_CLASS,
  UI_SELECT_CLASS,
} from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";
import { PageHeader } from "@/components/ui/page-header";
import { Switch } from "@/components/ui/switch";
import { Toast } from "@/components/ui/toast";

const KIND_LABELS: Record<string, string> = {
  builtin: "API",
  telegram: "Telegram",
  rss: "RSS",
  webpage: "Web",
};

const BUILTIN_DESCRIPTIONS: Record<string, string> = {
  remotive: "Public remote software, design, marketing, and product jobs.",
  arbeitnow: "International tech and non-tech postings via public API.",
  themuse: "Internships and early-career opportunities via public API.",
  remoteok: "Remote global postings across engineering and digital roles.",
  himalayas: "Global remote tech, product, and design jobs from Himalayas.",
  jobicy: "Worldwide remote openings across engineering, marketing, and operations.",
  workingnomads: "Curated remote tech, design, and digital nomad postings.",
  weworkremotely: "Famous remote job board for engineering, design, and product.",
  hnjobs: "Y Combinator startup engineering and product openings via Hacker News.",
};

const KIND_DESCRIPTIONS: Record<string, string> = {
  telegram: "Public Telegram channel — preview posts are fetched on each sync.",
  rss: "RSS / Atom feed — new entries are checked on each sync.",
  webpage: "Public webpage — opportunity links are collected on each sync.",
};

function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

function kindGlyph(src: JobSourceDto): string {
  if (src.kind === "builtin") return src.name.slice(0, 2).toUpperCase();
  if (src.kind === "telegram") return "TG";
  if (src.kind === "rss") return "RSS";
  if (src.kind === "webpage") return "WEB";
  return src.kind.slice(0, 3).toUpperCase();
}

function StatusDot({ tone }: { tone: "on" | "off" | "err" }) {
  const cls =
    tone === "on"
      ? "bg-[var(--status-matched-fg)]"
      : tone === "err"
        ? "bg-[var(--status-missing-fg)]"
        : "bg-[var(--border-strong)]";
  return <span aria-hidden="true" className={`h-[7px] w-[7px] rounded-full ${cls}`} />;
}

export function SourcesManager({
  initialSources,
}: {
  initialSources: JobSourceDto[];
}) {
  const [sources, setSources] = useState<JobSourceDto[]>(initialSources);
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [nameOverride, setNameOverride] = useState("");
  const [kindOverride, setKindOverride] = useState<
    "rss" | "telegram" | "webpage"
  >("rss");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testingSync, setTestingSync] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<JobSourceDto | null>(null);
  const [health, setHealth] = useState<StoredSourceHealth | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone?: "neutral" | "error";
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setHealth(loadLastSourceHealth()), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const detected = detectCustomSourceUrl(urlInput);
  const effectiveKind =
    detected.kind === "webpage" ? kindOverride : detected.apiKind;

  const builtinSources = sources.filter((src) => src.kind === "builtin");
  const customSources = sources.filter((src) => src.kind !== "builtin");

  function findSourceError(src: JobSourceDto): string | null {
    if (!src.enabled || !health) return null;
    const byKey = health.errorsByKey[src.key.toLowerCase()];
    if (byKey) return byKey;
    if (src.kind === "telegram") return health.errorsByKey["telegram"] ?? null;
    if (src.kind === "rss") return health.errorsByKey["rss"] ?? null;
    return null;
  }

  function sourceError(src: JobSourceDto) {
    const rawErr = findSourceError(src);
    return rawErr ? formatFriendlySourceError(rawErr) : null;
  }

  const activeCount = sources.filter((s) => s.enabled).length;
  const pausedCount = sources.length - activeCount;
  const problemCount = sources.filter((s) => Boolean(findSourceError(s))).length;

  async function toggleSourceWithUndo(
    source: JobSourceDto,
    nextEnabled: boolean
  ) {
    setBusyId(source.id);
    setErrorMsg(null);
    setSources((prev) =>
      prev.map((item) =>
        item.id === source.id ? { ...item, enabled: nextEnabled } : item
      )
    );
    try {
      const data = await apiFetch<{ source: JobSourceDto }>(
        `/api/sources/${encodeURIComponent(source.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ enabled: nextEnabled }),
        }
      );
      setSources((prev) =>
        prev.map((item) => (item.id === source.id ? data.source : item))
      );
      setToast({
        message: nextEnabled
          ? `Resumed ${source.name || formatSourceHost(source.url)}.`
          : `Paused ${source.name || formatSourceHost(source.url)}.`,
        actionLabel: "Undo",
        onAction: () => void toggleSourceWithUndo(data.source, !nextEnabled),
      });
    } catch (err) {
      setSources((prev) =>
        prev.map((item) =>
          item.id === source.id ? { ...item, enabled: !nextEnabled } : item
        )
      );
      setToast({
        tone: "error",
        message:
          err instanceof BrowserApiError
            ? err.message
            : "Could not update source status. Try again.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!removeTarget) return;
    const target = removeTarget;
    setBusyId(target.id);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/sources/${encodeURIComponent(target.id)}`, {
        method: "DELETE",
      });
      setSources((prev) => prev.filter((item) => item.id !== target.id));
      setRemoveTarget(null);
      setToast({
        message: `Removed ${target.name || formatSourceHost(target.url)}.`,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not remove source right now."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (detected.kind === "empty" || detected.kind === "unsupported") return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resolvedName =
        nameOverride.trim() || detected.suggestedName || formatSourceHost(urlInput);
      const data = await apiFetch<{ source: JobSourceDto }>("/api/sources", {
        method: "POST",
        body: JSON.stringify({
          name: resolvedName,
          url: urlInput.trim(),
          kind: effectiveKind,
        }),
      });
      setSources((prev) => [...prev, data.source]);
      setUrlInput("");
      setNameOverride("");
      setAddDrawerOpen(false);
      setToast({ message: `Added ${data.source.name}.` });
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not add that link. Make sure it is a valid public URL."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetrySync() {
    setTestingSync(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch<{ report: CollectionReport }>(
        "/api/opportunities/collect",
        { method: "POST", body: JSON.stringify({ limitPerSource: 2 }) }
      );
      saveLastSourceErrors(data.report.source_errors);
      setHealth(loadLastSourceHealth());
      setToast({
        message:
          data.report.source_errors.length > 0
            ? `Sync finished with ${data.report.source_errors.length} warning(s).`
            : `All active sources responded cleanly (${data.report.fetched_count} fetched).`,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not run live source check."
      );
    } finally {
      setTestingSync(false);
    }
  }

  const lastCheckedText = health?.checkedAt
    ? `Last sync ${health.checkedAt.slice(0, 16).replace("T", " ")} UTC`
    : "Last sync on next collect";

  const DETECT_TAG: Record<string, string> = {
    telegram: "Telegram detected",
    rss: "RSS feed detected",
    webpage: "Webpage detected",
    unsupported: "Unsupported link",
  };

  function renderSourceCard(src: JobSourceDto) {
    const friendlyErr = sourceError(src);
    const displayTitle = src.name.trim() || formatSourceHost(src.url);
    const isCustom = src.kind !== "builtin";
    const description =
      src.kind === "builtin"
        ? (BUILTIN_DESCRIPTIONS[src.key] ?? "Public opportunity feed.")
        : (KIND_DESCRIPTIONS[src.kind] ?? "Custom opportunity source.");

    return (
      <li
        key={src.id}
        className={`flex flex-col rounded-[12px] border bg-[var(--surface)] p-4 transition-colors ${
          friendlyErr
            ? "border-[var(--status-missing-border)]"
            : "border-[var(--border)] hover:border-[var(--border-strong)]"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] font-mono text-[10px] font-semibold uppercase text-[var(--ink-secondary)]">
              {kindGlyph(src)}
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-[var(--ink)]">
                {displayTitle}
              </h3>
              <p className="truncate font-mono text-[11px] text-[var(--ink-muted)]">
                {formatSourceHost(src.url)}
              </p>
            </div>
          </div>
          <Switch
            checked={src.enabled}
            disabled={busyId === src.id}
            onChange={(next) => void toggleSourceWithUndo(src, next)}
            label={`Toggle ${displayTitle}`}
          />
        </div>

        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {description}
        </p>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              friendlyErr
                ? "text-[var(--status-missing-fg)]"
                : src.enabled
                  ? "text-[var(--status-matched-fg)]"
                  : "text-[var(--ink-muted)]"
            }`}
          >
            <StatusDot
              tone={friendlyErr ? "err" : src.enabled ? "on" : "off"}
            />
            {friendlyErr ? "Problem" : src.enabled ? "Active" : "Paused"}
          </span>
          <div className="flex items-center gap-2">
            <Badge>{kindLabel(src.kind)}</Badge>
            {isCustom ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={busyId === src.id}
                onClick={() => setRemoveTarget(src)}
                className="text-[var(--ink-muted)] hover:text-[var(--status-missing-fg)]"
              >
                Remove
              </Button>
            ) : (
              <span className="text-[11px] text-[var(--ink-muted)]">
                Built-in
              </span>
            )}
          </div>
        </div>

        {friendlyErr ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[8px] border border-[var(--status-missing-border)] bg-[var(--status-missing-bg)] px-3 py-2.5">
            <p className="min-w-0 flex-1 basis-48 text-xs leading-relaxed text-[var(--status-missing-fg)]">
              {friendlyErr.reason} {friendlyErr.howToFix}
            </p>
            <Button
              variant="secondary"
              size="sm"
              disabled={testingSync}
              onClick={() => void handleRetrySync()}
            >
              Retry sync
            </Button>
          </div>
        ) : null}
      </li>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] space-y-6">
      <PageHeader
        eyebrow="WHERE OPPORTUNITIES COME FROM"
        title="Sources"
        description="Feeds that power your Discover catalog — checked on every sync."
        action={
          <>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setAddDrawerOpen(true)}
            >
              + Add custom feed
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={testingSync || activeCount === 0}
              onClick={() => void handleRetrySync()}
            >
              {testingSync ? "Syncing..." : "Sync sources"}
            </Button>
          </>
        }
        below={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-[var(--border)] py-2.5 text-xs text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <StatusDot tone="on" />
              {activeCount} active
            </span>
            <span className="inline-flex items-center gap-1.5">
              <StatusDot tone="off" />
              {pausedCount} paused
            </span>
            {problemCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-[var(--status-missing-fg)]">
                <StatusDot tone="err" />
                {problemCount} needs attention
              </span>
            ) : null}
            <span className="tabular-mono ml-auto text-[11px]">
              {lastCheckedText}
            </span>
          </div>
        }
      />

      {errorMsg ? (
        <InlineStatus variant="error" message={errorMsg} />
      ) : null}

      {/* Quick-add bar */}
      <form
        onSubmit={handleAddCustom}
        className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3.5"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="quick-source-url"
            type="url"
            aria-label="Feed or Telegram channel URL"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://t.me/freelance_ethio or https://example.com/jobs/feed.xml"
            className={`${UI_INPUT_CLASS} font-mono text-xs sm:text-[13px]`}
          />
          <Button
            type="submit"
            variant="primary"
            className="min-h-[44px] sm:min-h-[42px] shrink-0"
            disabled={
              submitting ||
              detected.kind === "empty" ||
              detected.kind === "unsupported"
            }
          >
            {submitting ? "Adding..." : "Add feed"}
          </Button>
        </div>

        {detected.kind !== "empty" ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
            <span
              className={`rounded-[5px] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${
                detected.kind === "unsupported"
                  ? "bg-[var(--status-missing-bg)] text-[var(--status-missing-fg)]"
                  : "bg-[var(--accent-soft)] text-[var(--accent)]"
              }`}
            >
              {DETECT_TAG[detected.kind] ?? detected.label}
            </span>
            <span className="text-[var(--ink-muted)]">
              {detected.kind === "unsupported"
                ? detected.helperText
                : `${detected.suggestedName} · ${detected.helperText}`}
            </span>
            {detected.kind === "unsupported" ? (
              <a
                href="/dashboard"
                className="font-medium text-[var(--accent)] underline underline-offset-2"
              >
                Analyze on Discover →
              </a>
            ) : null}
          </div>
        ) : (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[var(--ink-muted)]">Try</span>
            {[
              { label: "@ethio_tech_jobs", url: "https://t.me/ethio_tech_jobs" },
              { label: "@scholarship_ethiopia", url: "https://t.me/scholarship_ethiopia" },
              { label: "example.com/jobs/feed.xml", url: "https://example.com/jobs/feed.xml" },
            ].map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => setUrlInput(preset.url)}
                className="min-h-[28px] rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
      </form>

      {/* Built-in feeds */}
      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
            Built-in feeds
          </h2>
          <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
            {builtinSources.length}
          </span>
        </div>
        {builtinSources.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[var(--border-strong)] px-4 py-6 text-center">
            <p className="text-xs text-[var(--ink-muted)]">
              Built-in feeds appear here automatically.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {builtinSources.map(renderSourceCard)}
          </ul>
        )}
      </section>

      {/* Custom feeds */}
      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
            Your feeds
          </h2>
          <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
            {customSources.length}
          </span>
        </div>
        {customSources.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[var(--border-strong)] px-4 py-6 text-center">
            <p className="text-xs text-[var(--ink-muted)]">
              No custom feeds yet — paste a Telegram channel or RSS feed URL
              above to include local opportunities.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {customSources.map(renderSourceCard)}
          </ul>
        )}
      </section>

      <p className="text-[11px] text-[var(--ink-muted)]">
        Removing a feed never touches opportunities already in Pipeline.
      </p>

      {/* Slide-over Custom Source Drawer */}
      <Drawer
        open={addDrawerOpen}
        onClose={() => setAddDrawerOpen(false)}
        title="Add custom source"
        subtitle="Configure an RSS/Atom feed or public Telegram channel with a custom label"
      >
        <form onSubmit={handleAddCustom} className="space-y-4">
          <FormField
            label="Feed or Telegram channel URL"
            htmlFor="drawer-source-url"
            required
          >
            <input
              id="drawer-source-url"
              type="url"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://t.me/freelance_ethio or https://example.com/jobs/feed.xml"
              className={UI_INPUT_CLASS}
            />
          </FormField>

          <FormField
            label="Display name (optional)"
            htmlFor="drawer-source-name"
            helperText="Auto-generated from URL if left blank."
          >
            <input
              id="drawer-source-name"
              type="text"
              value={nameOverride}
              onChange={(e) => setNameOverride(e.target.value)}
              placeholder={detected.suggestedName || "Auto from link"}
              className={UI_INPUT_CLASS}
            />
          </FormField>

          {detected.kind === "webpage" ? (
            <FormField label="Source type" htmlFor="drawer-source-kind">
              <select
                id="drawer-source-kind"
                value={kindOverride}
                onChange={(e) =>
                  setKindOverride(e.target.value as "rss" | "telegram" | "webpage")
                }
                className={UI_SELECT_CLASS}
              >
                <option value="rss">RSS / Atom feed</option>
                <option value="telegram">Telegram channel</option>
                <option value="webpage">Webpage</option>
              </select>
            </FormField>
          ) : null}

          {detected.kind !== "empty" ? (
            <InlineStatus
              variant={detected.kind === "unsupported" ? "warning" : "info"}
              title={detected.label}
              message={detected.helperText}
            />
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setAddDrawerOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={
                submitting ||
                detected.kind === "empty" ||
                detected.kind === "unsupported"
              }
            >
              {submitting ? "Adding..." : "Save source"}
            </Button>
          </div>
        </form>
      </Drawer>

      <ConfirmDialog
        open={removeTarget !== null}
        title="Remove custom source?"
        description={
          removeTarget
            ? `"${
                removeTarget.name.trim() || formatSourceHost(removeTarget.url)
              }" will stop being checked during future syncs. Opportunities already saved in Pipeline remain intact.`
            : ""
        }
        confirmLabel="Remove source"
        busy={removeTarget !== null && busyId === removeTarget.id}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setRemoveTarget(null)}
      />

      {toast ? (
        <Toast
          message={toast.message}
          tone={toast.tone}
          action={
            toast.actionLabel
              ? { label: toast.actionLabel, onClick: toast.onAction }
              : undefined
          }
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}
