"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import { formatDateDisplay, getDeadlineSummary } from "@/lib/deadline-utils";
import {
  OUTCOME_STAGES,
  PIPELINE_STATUSES,
  type OutcomeStage,
  type PipelineStatus,
} from "@/lib/types/pipeline";
import { PipelineAddDrawer } from "@/components/pipeline/pipeline-add-drawer";
import { PipelineCard } from "@/components/pipeline/pipeline-card";
import { PipelineChecklistNotes } from "@/components/pipeline/pipeline-checklist-notes";
import {
  CHANNEL_LABELS,
  isOutcomeHighlight,
  isValidPipelineStatus,
  isWaitingOutcome,
  resolvePipelineOutcomeToken,
  type PipelineKpiFilter,
  type PipelineViewMode,
  type SavedOpportunityItem,
} from "@/components/pipeline/pipeline-helpers";
import { PipelineKpiStrip } from "@/components/pipeline/pipeline-kpi-strip";
import { PipelinePrepSteps } from "@/components/pipeline/pipeline-prep-steps";
import { PipelineRepliesPanel } from "@/components/pipeline/pipeline-replies-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { UI_SELECT_CLASS } from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";
import { ListRow } from "@/components/ui/list-row";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill } from "@/components/ui/status-pill";
import { Tabs } from "@/components/ui/tabs";
import { Toast, type ToastAction } from "@/components/ui/toast";
import {
  readRepliesState,
  subscribeReplies,
} from "@/lib/replies/store";

const STAGE_LABEL: Record<PipelineStatus, string> = {
  Discovered: "Discovered",
  Ready: "Ready to submit",
  Submitted: "Submitted",
};

export function PipelineBoard({
  initialItems,
  serverNowMs,
  onboardingStepLabel = null,
}: {
  initialItems: SavedOpportunityItem[];
  serverNowMs: number;
  onboardingStepLabel?: string | null;
}) {
  const searchParams = useSearchParams();

  const [items, setItems] = useState<SavedOpportunityItem[]>(initialItems);
  const [searchQuery, setSearchQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<PipelineStatus | null>(null);
  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SavedOpportunityItem | null>(
    null
  );
  const [showOutcomes, setShowOutcomes] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"prep" | "checklist" | "replies">(
    "prep"
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: "neutral" | "error";
    action?: ToastAction;
  } | null>(null);

  const viewParam = searchParams.get("view");
  const viewMode: PipelineViewMode =
    viewParam === "board" || viewParam === "deadlines" ? viewParam : "launchpad";

  const kpiParam = searchParams.get("kpi");
  const kpiFilter: PipelineKpiFilter =
    kpiParam === "closing_soon" ||
    kpiParam === "ready" ||
    kpiParam === "submitted" ||
    kpiParam === "waiting"
      ? kpiParam
      : "all";

  const openId = searchParams.get("open");
  const activeItem = useMemo(
    () => (openId ? items.find((i) => i.id === openId) ?? null : null),
    [items, openId]
  );

  function updateQuery(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `/pipeline?${qs}` : "/pipeline");
  }

  function showToast(
    message: string,
    tone: "neutral" | "error" = "neutral",
    action?: ToastAction
  ) {
    setToast({ message, tone, action });
  }

  async function patchOpportunity(
    id: string,
    payload: Record<string, unknown>,
    fallbackMessage: string,
    toastMessage?: string
  ): Promise<SavedOpportunityItem | null> {
    setBusyId(id);
    setErrorMsg(null);
    try {
      const data = await apiFetch<{ item: SavedOpportunityItem }>(
        `/api/opportunities/saved/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(payload) }
      );
      setItems((prev) => prev.map((it) => (it.id === id ? data.item : it)));
      if (toastMessage) showToast(toastMessage);
      return data.item;
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError ? err.message : fallbackMessage
      );
      return null;
    } finally {
      setBusyId(null);
    }
  }

  async function handleMoveStage(
    item: SavedOpportunityItem,
    nextStage: PipelineStatus,
    allowUndo = true
  ) {
    const prevStage = isValidPipelineStatus(item.status)
      ? item.status
      : "Discovered";
    if (prevStage === nextStage) return;

    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, status: nextStage } : it))
    );
    const updated = await patchOpportunity(
      item.id,
      { status: nextStage },
      "Could not move stage."
    );
    if (!updated) {
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, status: prevStage } : it))
      );
      return;
    }
    if (allowUndo) {
      showToast(`Moved "${item.title}" to ${STAGE_LABEL[nextStage]}.`, "neutral", {
        label: "Undo",
        onClick: () => void handleMoveStage(updated, prevStage, false),
      });
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setBusyId(id);
    setDeleteTarget(null);
    try {
      await apiFetch(`/api/opportunities/saved/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setItems((prev) => prev.filter((it) => it.id !== id));
      if (openId === id) updateQuery({ open: null });
      showToast("Opportunity removed from pipeline.");
    } catch (err) {
      showToast(
        err instanceof BrowserApiError
          ? err.message
          : "Could not remove opportunity.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  const discoveredCount = items.filter((it) => it.status === "Discovered").length;
  const readyCount = items.filter((it) => it.status === "Ready").length;
  const repliesState = useSyncExternalStore(
    subscribeReplies,
    readRepliesState,
    readRepliesState
  );
  const showReplyNudge =
    items.some((it) => it.status === "Submitted") &&
    !repliesState.setup.completed;
  const submittedCount = items.filter((it) => it.status === "Submitted").length;
  const closingSoonCount = items.filter(
    (it) =>
      getDeadlineSummary(it.deadline, it.status, serverNowMs).urgency === "urgent"
  ).length;
  const waitingCount = items.filter((it) =>
    isWaitingOutcome(it.outcomeStage)
  ).length;
  const outcomeItems = items.filter((it) => isOutcomeHighlight(it.outcomeStage));

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (kpiFilter === "closing_soon") {
        if (
          getDeadlineSummary(it.deadline, it.status, serverNowMs).urgency !==
          "urgent"
        ) {
          return false;
        }
      } else if (kpiFilter === "ready" && it.status !== "Ready") {
        return false;
      } else if (kpiFilter === "submitted" && it.status !== "Submitted") {
        return false;
      } else if (kpiFilter === "waiting" && !isWaitingOutcome(it.outcomeStage)) {
        return false;
      }

      if (q) {
        const hay = `${it.title} ${it.organization} ${it.opportunityType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, kpiFilter, searchQuery, serverNowMs]);

  const attentionItems = useMemo(() => {
    if (kpiFilter !== "all" || searchQuery.trim()) return [];
    return visibleItems
      .filter((it) => {
        if (it.status === "Submitted") return false;
        const dl = getDeadlineSummary(it.deadline, it.status, serverNowMs);
        return dl.urgency === "urgent" || it.status === "Ready";
      })
      .slice(0, 2);
  }, [visibleItems, kpiFilter, searchQuery, serverNowMs]);

  const attentionIds = useMemo(
    () => new Set(attentionItems.map((i) => i.id)),
    [attentionItems]
  );

  const studioGridItems = useMemo(
    () => visibleItems.filter((it) => !attentionIds.has(it.id)),
    [visibleItems, attentionIds]
  );

  const deadlineGroups = useMemo(() => {
    const urgent: SavedOpportunityItem[] = [];
    const upcoming: SavedOpportunityItem[] = [];
    const rolling: SavedOpportunityItem[] = [];
    const submitted: SavedOpportunityItem[] = [];
    for (const it of visibleItems) {
      if (it.status === "Submitted") {
        submitted.push(it);
        continue;
      }
      const dl = getDeadlineSummary(it.deadline, it.status, serverNowMs);
      if (dl.urgency === "urgent" || dl.urgency === "overdue") urgent.push(it);
      else if (dl.urgency === "upcoming") upcoming.push(it);
      else rolling.push(it);
    }
    return [
      { key: "urgent", title: "Needs immediate attention (<= 7d / overdue)", items: urgent },
      { key: "upcoming", title: "Upcoming deadlines", items: upcoming },
      { key: "rolling", title: "Rolling / No deadline", items: rolling },
      { key: "submitted", title: "Submitted", items: submitted },
    ].filter((g) => g.items.length > 0);
  }, [visibleItems, serverNowMs]);

  const totalItemsCount = items.length || 1;
  const discPct = Math.round((discoveredCount / totalItemsCount) * 100);
  const readyPct = Math.round((readyCount / totalItemsCount) * 100);
  const subPct = Math.max(0, 100 - discPct - readyPct);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="PREPARE & TRACK"
        title="Pipeline"
        description="Prepare evidence-grounded drafts, complete checklists, and track every deadline."
        action={
          <Button
            variant="primary"
            size="md"
            onClick={() => setShowAddDrawer(true)}
          >
            + Add opportunity
          </Button>
        }
        below={
          items.length > 0 ? (
            <div className="space-y-1.5 pt-1">
              <div className="flex h-2 w-full overflow-hidden rounded-[6px] bg-[var(--surface-subtle)]">
                {discoveredCount > 0 ? (
                  <div
                    style={{ width: `${discPct}%` }}
                    className="bg-[var(--ink-muted)]/45 transition-all"
                    title={`Discovered: ${discoveredCount}`}
                  />
                ) : null}
                {readyCount > 0 ? (
                  <div
                    style={{ width: `${readyPct}%` }}
                    className="bg-[var(--status-confirm-fg)]/75 transition-all"
                    title={`Ready: ${readyCount}`}
                  />
                ) : null}
                {submittedCount > 0 ? (
                  <div
                    style={{ width: `${subPct}%` }}
                    className="bg-[var(--accent)] transition-all"
                    title={`Submitted: ${submittedCount}`}
                  />
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--ink-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[6px] bg-[var(--ink-muted)]/45" />
                  Discovered <strong className="tabular-mono text-[var(--ink)]">{discoveredCount}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[6px] bg-[var(--status-confirm-fg)]/75" />
                  Ready to submit <strong className="tabular-mono text-[var(--ink)]">{readyCount}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[6px] bg-[var(--accent)]" />
                  Submitted <strong className="tabular-mono text-[var(--ink)]">{submittedCount}</strong>
                </span>
              </div>
            </div>
          ) : null
        }
      />

      {errorMsg ? (
        <InlineStatus
          variant="error"
          title="Could not update pipeline"
          message={errorMsg}
          actionLabel="Dismiss"
          onAction={() => setErrorMsg(null)}
        />
      ) : null}

      {showReplyNudge ? (
        <InlineStatus
          variant="info"
          title="Track employer replies"
          message="You've submitted applications. Set up reply tracking and OpportunityHub watches for employer replies, then drafts responses for your approval — nothing sends without you."
          actionLabel="Set up replies"
          actionHref="/replies"
        />
      ) : null}

      {items.length === 0 ? (
        <div className="space-y-3">
          {onboardingStepLabel ? (
            <p className="text-center font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              {onboardingStepLabel}
            </p>
          ) : null}
          <EmptyState
            title="Nothing tracked yet"
            description="Save a match from Discover and it lands here with a prep checklist, deadline countdown, and a place for your application draft and employer replies."
            actionLabel="Back to Discover"
            actionHref="/dashboard"
            secondaryActionLabel="Add manually"
            onSecondaryAction={() => setShowAddDrawer(true)}
          />
        </div>
      ) : (
        <>
          {/* Unified Controls: Mode Switcher + Search + Filter Pills */}
          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="overflow-x-auto">
                <Tabs<PipelineViewMode>
                  ariaLabel="Pipeline workspace view"
                  variant="segmented"
                  activeTab={viewMode}
                  onChange={(next) =>
                    updateQuery({ view: next === "launchpad" ? null : next })
                  }
                  items={[
                    { id: "launchpad", label: "Launchpad", count: visibleItems.length },
                    { id: "board", label: "Kanban board" },
                    { id: "deadlines", label: "Deadline timeline" },
                  ]}
                />
              </div>

              <div className="w-full sm:w-64">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter saved role or company..."
                  aria-label="Filter pipeline opportunities"
                  className="min-h-[42px] sm:min-h-[36px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-base sm:text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                />
              </div>
            </div>

            <PipelineKpiStrip
              activeFilter={kpiFilter}
              onSelectFilter={(next) =>
                updateQuery({ kpi: next === "all" ? null : next })
              }
              totalCount={items.length}
              closingSoonCount={closingSoonCount}
              readyCount={readyCount}
              submittedCount={submittedCount}
              waitingCount={waitingCount}
            />
          </div>

          {visibleItems.length === 0 ? (
            <EmptyState
              title="No matching saved opportunities"
              description="Clear your search text or switch filter pills to view all saved roles."
              actionLabel="Show all saved"
              onAction={() => {
                setSearchQuery("");
                updateQuery({ kpi: null });
              }}
            />
          ) : viewMode === "launchpad" ? (
            <div className="space-y-6">
              {attentionItems.length > 0 ? (
                <section className="space-y-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--status-closing-fg)]">
                    Priority action queue ({attentionItems.length})
                  </h2>
                  <div className="grid gap-4 md:grid-cols-2">
                    {attentionItems.map((it) => (
                      <PipelineCard
                        key={it.id}
                        item={it}
                        serverNowMs={serverNowMs}
                        urgentHighlight
                        busy={busyId === it.id}
                        onOpenDrawer={() => {
                          setDrawerTab("prep");
                          updateQuery({ open: it.id });
                        }}
                        onMoveStage={(next) => void handleMoveStage(it, next)}
                        onDelete={() => setDeleteTarget(it)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {studioGridItems.length > 0 ? (
                <section className="space-y-2.5">
                  {attentionItems.length > 0 ? (
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      All other opportunities ({studioGridItems.length})
                    </h2>
                  ) : null}
                  <div className="grid gap-4 md:grid-cols-2">
                    {studioGridItems.map((it) => (
                      <PipelineCard
                        key={it.id}
                        item={it}
                        serverNowMs={serverNowMs}
                        busy={busyId === it.id}
                        onOpenDrawer={() => {
                          setDrawerTab("prep");
                          updateQuery({ open: it.id });
                        }}
                        onMoveStage={(next) => void handleMoveStage(it, next)}
                        onDelete={() => setDeleteTarget(it)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          ) : viewMode === "board" ? (
            <div className="grid gap-4 lg:grid-cols-3">
              {PIPELINE_STATUSES.map((stage) => {
                const colItems = visibleItems.filter((it) => it.status === stage);
                const isOver = dragTarget === stage;
                return (
                  <section
                    key={stage}
                    aria-label={STAGE_LABEL[stage]}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragTarget(stage);
                    }}
                    onDragLeave={() => setDragTarget(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragTarget(null);
                      const dragged = items.find((it) => it.id === draggingId);
                      setDraggingId(null);
                      if (dragged) void handleMoveStage(dragged, stage);
                    }}
                    className={`rounded-[12px] border p-3 space-y-2.5 min-h-[240px] ${
                      isOver
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--border)] bg-[var(--surface-muted)]"
                    }`}
                  >
                    <header className="flex items-center justify-between px-1">
                      <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                        {STAGE_LABEL[stage]}
                      </h2>
                      <Badge tone="neutral">{colItems.length}</Badge>
                    </header>
                    {colItems.length === 0 ? (
                      <p className="px-1 py-6 text-center text-xs text-[var(--ink-muted)]">
                        Drop cards here to move to {STAGE_LABEL[stage].toLowerCase()}.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {colItems.map((it) => (
                          <PipelineCard
                            key={it.id}
                            item={it}
                            variant="compact"
                            serverNowMs={serverNowMs}
                            busy={busyId === it.id}
                            onDragStart={() => setDraggingId(it.id)}
                            onOpenDrawer={() => {
                              setDrawerTab("prep");
                              updateQuery({ open: it.id });
                            }}
                            onMoveStage={(next) => void handleMoveStage(it, next)}
                            onDelete={() => setDeleteTarget(it)}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="space-y-5">
              {deadlineGroups.map((group) => (
                <section
                  key={group.key}
                  className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
                >
                  <header className="border-b border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-[var(--ink)]">
                      {group.title}
                    </h2>
                    <Badge mono>{group.items.length}</Badge>
                  </header>
                  <div className="divide-y divide-[var(--border)] px-1.5">
                    {group.items.map((it) => {
                      const dl = getDeadlineSummary(
                        it.deadline,
                        it.status,
                        serverNowMs
                      );
                      const outcome = resolvePipelineOutcomeToken(it);
                      return (
                        <ListRow
                          key={it.id}
                          title={it.title}
                          meta={`${it.organization} · ${
                            CHANNEL_LABELS[
                              it.submissionChannel as keyof typeof CHANNEL_LABELS
                            ] ?? "Unspecified"
                          } · Stage: ${it.status}`}
                          status={
                            <div className="flex items-center gap-1.5">
                              <StatusPill
                                token={
                                  dl.urgency === "urgent"
                                    ? "CLOSING_SOON"
                                    : dl.urgency === "overdue"
                                      ? "EXPIRED"
                                      : outcome.token
                                }
                                mono
                                label={
                                  it.deadline
                                    ? `${formatDateDisplay(it.deadline)} (${dl.label})`
                                    : dl.label
                                }
                              />
                            </div>
                          }
                          trailing={
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setDrawerTab("prep");
                                updateQuery({ open: it.id });
                              }}
                            >
                              Open studio →
                            </Button>
                          }
                        />
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {outcomeItems.length > 0 ? (
            <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4">
              <button
                type="button"
                onClick={() => setShowOutcomes((v) => !v)}
                className="flex w-full items-center justify-between text-left text-sm font-semibold text-[var(--ink)]"
              >
                <span>
                  Decisions &amp; Interviews ({outcomeItems.length} in Screening /
                  Interviewing / Offer / Rejected)
                </span>
                <span className="text-xs font-medium text-[var(--accent)]">
                  {showOutcomes ? "Hide" : "Show"}
                </span>
              </button>
              {showOutcomes ? (
                <div className="mt-3 divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {outcomeItems.map((it) => (
                    <ListRow
                      key={it.id}
                      title={it.title}
                      meta={it.organization}
                      status={<Badge tone="accent">{it.outcomeStage}</Badge>}
                      trailing={
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setDrawerTab("checklist");
                            updateQuery({ open: it.id });
                          }}
                        >
                          Update outcome
                        </Button>
                      }
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      {/* Spacious Application Studio Drawer */}
      <Drawer
        open={Boolean(activeItem)}
        onClose={() => updateQuery({ open: null })}
        title={activeItem?.title ?? "Application Studio"}
        subtitle={activeItem?.organization}
        size="lg"
      >
        {activeItem ? (
          <div className="space-y-4">
            {/* Quick Controls Header Inside Studio */}
            <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <StatusPill
                  token={resolvePipelineOutcomeToken(activeItem).token}
                  label={resolvePipelineOutcomeToken(activeItem).label}
                />
                <select
                  aria-label="Pipeline stage"
                  disabled={busyId === activeItem.id}
                  value={activeItem.status}
                  onChange={(e) =>
                    void handleMoveStage(
                      activeItem,
                      e.target.value as PipelineStatus
                    )
                  }
                  className={`${UI_SELECT_CLASS} !w-auto max-w-full text-xs !py-1`}
                >
                  {PIPELINE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      Stage: {st}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Application outcome"
                  disabled={busyId === activeItem.id}
                  value={activeItem.outcomeStage || "Pending"}
                  onChange={(e) =>
                    void patchOpportunity(
                      activeItem.id,
                      { outcomeStage: e.target.value as OutcomeStage },
                      "Could not update outcome.",
                      `Outcome updated to ${e.target.value}.`
                    )
                  }
                  className={`${UI_SELECT_CLASS} !w-auto max-w-full text-xs !py-1`}
                >
                  {OUTCOME_STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      Outcome: {stage}
                    </option>
                  ))}
                </select>
              </div>

              {activeItem.applicationUrl || activeItem.sourceUrl ? (
                <a
                  href={activeItem.applicationUrl ?? activeItem.sourceUrl ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-[var(--accent)] underline underline-offset-2"
                >
                  Open original post ↗
                </a>
              ) : null}
            </div>

            <Tabs<"prep" | "checklist" | "replies">
              ariaLabel="Application Studio sections"
              variant="underline"
              activeTab={drawerTab}
              onChange={setDrawerTab}
              items={[
                { id: "prep", label: "Tailored Prep & Drafts" },
                {
                  id: "checklist",
                  label: "Checklist & Notes",
                  count: activeItem.checklist.length,
                },
                { id: "replies", label: "Replies & timeline" },
              ]}
            />

            {drawerTab === "prep" ? (
              <PipelinePrepSteps
                key={activeItem.id}
                item={activeItem}
                busy={busyId === activeItem.id}
                onItemUpdated={(updated) =>
                  setItems((prev) =>
                    prev.map((it) => (it.id === updated.id ? updated : it))
                  )
                }
                onPatch={patchOpportunity}
                onNotify={showToast}
              />
            ) : drawerTab === "checklist" ? (
              <PipelineChecklistNotes
                key={activeItem.id}
                item={activeItem}
                busy={busyId === activeItem.id}
                onPatch={patchOpportunity}
              />
            ) : (
              <PipelineRepliesPanel
                opportunityId={activeItem.id}
                title={activeItem.title}
                organization={activeItem.organization}
                outcomeStage={activeItem.outcomeStage}
                appliedAt={activeItem.submittedAt ?? activeItem.createdAt}
              />
            )}
          </div>
        ) : null}
      </Drawer>

      <PipelineAddDrawer
        open={showAddDrawer}
        onClose={() => setShowAddDrawer(false)}
        onAdded={(added) => {
          setItems((prev) => [
            added,
            ...prev.filter((it) => it.id !== added.id),
          ]);
          showToast(`Added "${added.title}" to Discovered.`);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove "${deleteTarget?.title ?? ""}"?`}
        description="This removes its checklist progress, private notes, and prepared application drafts from your pipeline."
        confirmLabel="Remove"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />

      {toast ? (
        <Toast
          message={toast.message}
          tone={toast.tone}
          action={toast.action}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}
