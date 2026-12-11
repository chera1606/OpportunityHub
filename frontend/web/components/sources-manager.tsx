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
import { EmptyState } from "@/components/ui/empty-state";
import {
  FormField,
  UI_INPUT_CLASS,
  UI_SELECT_CLASS,
} from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill } from "@/components/ui/status-pill";
import { Switch } from "@/components/ui/switch";
import { Toast } from "@/components/ui/toast";

const BUILTIN_DESCRIPTIONS: Record<string, string> = {
  remotive: "Public remote software, design, marketing, and product jobs.",
  arbeitnow: "International tech and non-tech postings via public API.",
  themuse: "Internships and early-career opportunities via public API.",
  remoteok: "Remote global postings across engineering and digital roles.",
};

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
    ? `Last sync: ${health.checkedAt.slice(0, 16).replace("T", " ")} UTC`
    : "Checked when you refresh catalog or click Test active sources";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="WHERE OPPORTUNITIES COME FROM"
        title="Sources"
        description="Connect public job boards, university RSS feeds, and public Telegram channels that power your Discover catalog."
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
              {testingSync ? "Syncing sources..." : "Sync sources"}
            </Button>
          </>
        }
        below={
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill token="MATCHED" label={`${activeCount} Active`} />
              <StatusPill token="EXPIRED" label={`${pausedCount} Paused`} />
              {problemCount > 0 ? (
                <StatusPill
                  token="MISSING"
                  label={`${problemCount} Needs attention`}
                />
              ) : null}
            </div>
            <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
              {lastCheckedText}
            </span>
          </div>
        }
      />

      {errorMsg ? (
        <InlineStatus variant="error" message={errorMsg} />
      ) : null}

      {/* Quick-Paste Link Strip */}
      <form
        onSubmit={handleAddCustom}
        className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <FormField
              label="Quick-add Telegram channel or RSS/Atom feed URL"
              htmlFor="quick-source-url"
            >
              <input
                id="quick-source-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://t.me/freelance_ethio or https://example.com/jobs/feed.xml"
                className={UI_INPUT_CLASS}
              />
            </FormField>
          </div>

          <Button
            type="submit"
            variant="secondary"
            className="min-h-[44px] sm:min-h-[36px] shrink-0"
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
          <InlineStatus
            variant={detected.kind === "unsupported" ? "warning" : "info"}
            title={detected.label}
            message={detected.helperText}
            actionLabel={
              detected.kind === "unsupported"
                ? "Analyze single link on Discover"
                : undefined
            }
            actionHref={
              detected.kind === "unsupported" ? "/dashboard" : undefined
            }
          />
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
            <span className="text-[11px] text-[var(--ink-muted)]">
              Try a public Telegram channel:
            </span>
            {[
              { label: "@freelance_ethio", url: "https://t.me/freelance_ethio" },
              { label: "@ethio_tech_jobs", url: "https://t.me/ethio_tech_jobs" },
              { label: "@scholarship_ethiopia", url: "https://t.me/scholarship_ethiopia" },
            ].map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => setUrlInput(preset.url)}
                className="min-h-[32px] rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)] transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
      </form>

      {/* Built-in Feeds Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Built-in feeds ({builtinSources.length})
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {builtinSources.map((src) => {
            const rawErr = findSourceError(src);
            const friendlyErr = rawErr
              ? formatFriendlySourceError(rawErr)
              : null;

            return (
              <article
                key={src.id}
                className={`min-w-0 rounded-[12px] border bg-[var(--surface)] p-4 space-y-3 transition-colors ${
                  friendlyErr
                    ? "border-[var(--status-missing-border)]"
                    : src.enabled
                      ? "border-[var(--border)]"
                      : "border-[var(--border)] opacity-80"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] font-mono text-xs font-semibold text-[var(--ink)]">
                      {src.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--ink)]">
                        {src.name}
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
                    label={`Toggle ${src.name}`}
                  />
                </div>

                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {BUILTIN_DESCRIPTIONS[src.key] ?? "Public opportunity feed"}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
                  <Badge>PUBLIC API</Badge>
                  {friendlyErr ? (
                    <StatusPill token="MISSING" label="Problem" />
                  ) : (
                    <StatusPill
                      token={src.enabled ? "MATCHED" : "EXPIRED"}
                      label={src.enabled ? "Active" : "Paused"}
                    />
                  )}
                </div>

                {friendlyErr ? (
                  <InlineStatus
                    variant="error"
                    message={`${friendlyErr.reason} ${friendlyErr.howToFix}`}
                    actionLabel="Retry"
                    onAction={() => void handleRetrySync()}
                  />
                ) : null}
              </article>
            );
          })}
        </div>
      </section>

      {/* Custom Feeds Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Your custom feeds ({customSources.length})
          </h2>
        </div>

        {customSources.length === 0 ? (
          <EmptyState
            title="No custom feeds added yet"
            description="Add an RSS/Atom job feed or a public Telegram channel (like https://t.me/freelance_ethio) to include local opportunities."
            actionLabel="+ Add custom feed"
            onAction={() => setAddDrawerOpen(true)}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {customSources.map((src) => {
              const rawErr = findSourceError(src);
              const friendlyErr = rawErr
                ? formatFriendlySourceError(rawErr)
                : null;
              const displayTitle =
                src.name.trim() || formatSourceHost(src.url);

              return (
                <article
                  key={src.id}
                  className={`min-w-0 rounded-[12px] border bg-[var(--surface)] p-4 space-y-3 ${
                    friendlyErr
                      ? "border-[var(--status-missing-border)]"
                      : "border-[var(--border)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] font-mono text-[11px] font-semibold uppercase text-[var(--ink)]">
                        {src.kind === "telegram"
                          ? "TG"
                          : src.kind === "rss"
                            ? "RSS"
                            : "WEB"}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[var(--ink)] truncate">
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

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
                    <div className="flex items-center gap-1.5">
                      <Badge>
                        {src.kind === "telegram"
                          ? "Telegram"
                          : src.kind === "rss"
                            ? "RSS / Atom"
                            : "Webpage"}
                      </Badge>
                      {friendlyErr ? (
                        <StatusPill token="MISSING" label="Problem" />
                      ) : (
                        <StatusPill
                          token={src.enabled ? "MATCHED" : "EXPIRED"}
                          label={src.enabled ? "Active" : "Paused"}
                        />
                      )}
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === src.id}
                      onClick={() => setRemoveTarget(src)}
                    >
                      Remove
                    </Button>
                  </div>

                  {friendlyErr ? (
                    <InlineStatus
                      variant="error"
                      message={`${friendlyErr.reason} ${friendlyErr.howToFix}`}
                      actionLabel="Retry"
                      onAction={() => void handleRetrySync()}
                    />
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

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
