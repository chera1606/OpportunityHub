"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import { getDeadlineSummary, type DeadlineUrgency } from "@/lib/deadline-utils";
import type { SavedOpportunityDto } from "@/lib/services/opportunity-service";
import type { ApplicationPrepPack } from "@/lib/types/ai";
import {
  OUTCOME_STAGES,
  PIPELINE_STATUSES,
  SUBMISSION_CHANNELS,
  type ChecklistItem,
  type OutcomeStage,
  type PipelineStatus,
  type SubmissionChannel,
} from "@/lib/types/pipeline";
import {
  OpportunityDetailDrawer,
  type OpportunityDetailData,
} from "@/components/opportunity-detail-drawer";

export type SavedOpportunityItem = SavedOpportunityDto;

type ViewMode = "cards" | "deadlines";
type SortMode = "deadline" | "updated";

const STATUS_BADGE_CLASSES: Record<PipelineStatus, string> = {
  Discovered: "bg-slate-100 text-slate-700",
  Ready: "bg-amber-50 text-amber-800 border border-amber-200",
  Submitted: "bg-emerald-50 text-emerald-700 border border-emerald-200",
};

const URGENCY_BADGE_CLASSES: Record<DeadlineUrgency, string> = {
  overdue: "bg-rose-50 text-rose-700 border border-rose-200",
  urgent: "bg-amber-50 text-amber-800 border border-amber-200",
  upcoming: "bg-slate-100 text-slate-700",
  none: "bg-slate-100 text-slate-500",
};

const CHANNEL_LABELS: Record<SubmissionChannel, string> = {
  web_form: "Web Form",
  email: "Email Application",
  portal: "Company / Uni Portal",
  telegram: "Telegram / Direct",
  unknown: "Unspecified",
};

const DRAFT_KIND_LABELS: Record<string, string> = {
  email: "Email Application Draft",
  cover_letter: "Cover Letter Draft",
  form_answers: "Form Answers & Cover Note",
  essay_outline: "Essay & Statement Outline",
};

export function PipelineBoard({
  initialItems,
  serverNowMs,
}: {
  initialItems: SavedOpportunityItem[];
  serverNowMs: number;
}) {
  const [items, setItems] = useState<SavedOpportunityItem[]>(initialItems);
  const [filter, setFilter] = useState<"All" | PipelineStatus>("All");
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [sortMode, setSortMode] = useState<SortMode>("deadline");

  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [deadlineDraft, setDeadlineDraft] = useState("");
  const [channelDraft, setChannelDraft] =
    useState<SubmissionChannel>("web_form");
  const [appUrlDraft, setAppUrlDraft] = useState("");
  const [checklistInputById, setChecklistInputById] = useState<
    Record<string, string>
  >({});

  // On-demand Application Prep Agent & Human Approval state
  const [openPrepId, setOpenPrepId] = useState<string | null>(null);
  const [formTextById, setFormTextById] = useState<Record<string, string>>({});
  const [mergeStepsById, setMergeStepsById] = useState<Record<string, boolean>>(
    {}
  );
  const [draftEditsById, setDraftEditsById] = useState<
    Record<string, ApplicationPrepPack>
  >({});
  const [missingProfileInputsById, setMissingProfileInputsById] = useState<
    Record<string, { githubUrl?: string; linkedinUrl?: string; cvText?: string }>
  >({});
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] =
    useState<OpportunityDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newOrg, setNewOrg] = useState("");
  const [newDeadline, setNewDeadline] = useState("");
  const [newChannel, setNewChannel] = useState<SubmissionChannel>("web_form");
  const [newAppUrl, setNewAppUrl] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newSummary, setNewSummary] = useState("");
  const [adding, setAdding] = useState(false);

  const urgentCount = items.filter((item) => {
    const u = getDeadlineSummary(item.deadline, item.status, serverNowMs).urgency;
    return u === "urgent";
  }).length;
  const overdueCount = items.filter((item) => {
    const u = getDeadlineSummary(item.deadline, item.status, serverNowMs).urgency;
    return u === "overdue";
  }).length;
  const submittedCount = items.filter((item) => item.status === "Submitted").length;

  const filteredItems =
    filter === "All" ? items : items.filter((item) => item.status === filter);

  const visibleItems = [...filteredItems].sort((a, b) => {
    if (sortMode === "deadline") {
      const aTime = getDeadlineSummary(
        a.deadline,
        a.status,
        serverNowMs
      ).sortTimestamp;
      const bTime = getDeadlineSummary(
        b.deadline,
        b.status,
        serverNowMs
      ).sortTimestamp;
      if (aTime !== bTime) {
        return aTime - bTime;
      }
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  function getActivePrep(item: SavedOpportunityItem): ApplicationPrepPack | null {
    return draftEditsById[item.id] ?? item.prepPack;
  }

  async function patchOpportunity(
    id: string,
    payload: Record<string, unknown>,
    fallbackMessage: string
  ) {
    setBusyId(id);
    setError(null);
    try {
      const data = await apiFetch<{ item: SavedOpportunityItem }>(
        `/api/opportunities/saved/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );
      setItems((prev) =>
        prev.map((item) => (item.id === id ? data.item : item))
      );
      return data.item;
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : fallbackMessage
      );
      return null;
    } finally {
      setBusyId(null);
    }
  }

  async function handlePrepareApplication(id: string) {
    setPreparingId(id);
    setError(null);
    try {
      const data = await apiFetch<{ item: SavedOpportunityItem }>(
        `/api/opportunities/saved/${encodeURIComponent(id)}/prepare`,
        {
          method: "POST",
          body: JSON.stringify({
            formText: formTextById[id] ?? null,
            appendChecklistSteps: mergeStepsById[id] ?? true,
          }),
        }
      );
      setItems((prev) =>
        prev.map((item) => (item.id === id ? data.item : item))
      );
      setDraftEditsById((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Application preparation failed. Ensure backend/ai-agent is running."
      );
    } finally {
      setPreparingId(null);
    }
  }

  async function handleSaveMissingProfileAndRegenerate(id: string) {
    const inputs = missingProfileInputsById[id] ?? {};
    const profilePatch: Record<string, string> = {};
    if (inputs.githubUrl?.trim()) profilePatch.githubUrl = inputs.githubUrl.trim();
    if (inputs.linkedinUrl?.trim()) profilePatch.linkedinUrl = inputs.linkedinUrl.trim();
    if (inputs.cvText?.trim()) profilePatch.cvText = inputs.cvText.trim();

    if (Object.keys(profilePatch).length === 0) {
      setError("Enter at least one missing detail (GitHub, LinkedIn, or CV highlights) first.");
      return;
    }

    setPreparingId(id);
    setError(null);
    try {
      await apiFetch("/api/profile", {
        method: "PUT",
        body: JSON.stringify(profilePatch),
      });
      await handlePrepareApplication(id);
      setMissingProfileInputsById((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Failed to save profile details and regenerate draft."
      );
      setPreparingId(null);
    }
  }

  async function handleApprovePrep(item: SavedOpportunityItem, approve: boolean) {
    const editedPack = getActivePrep(item);
    if (!editedPack) {
      return;
    }
    const updated = await patchOpportunity(
      item.id,
      {
        prepPack: editedPack,
        prepApproved: approve,
        ...(approve && item.status === "Discovered" ? { status: "Ready" } : {}),
      },
      "Failed to save draft approval."
    );
    if (updated) {
      setDraftEditsById((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  }

  async function handleCopyDraft(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      setCopiedId(null);
    }
  }

  async function handleStatusChange(id: string, nextStatus: PipelineStatus) {
    await patchOpportunity(
      id,
      { status: nextStatus },
      "Failed to update stage."
    );
  }

  async function handleOutcomeChange(id: string, nextOutcome: OutcomeStage) {
    await patchOpportunity(
      id,
      { outcomeStage: nextOutcome },
      "Failed to update application outcome."
    );
  }

  async function handleSaveNotes(id: string) {
    const updated = await patchOpportunity(
      id,
      { notes: notesDraft },
      "Failed to save notes."
    );
    if (updated) {
      setEditingNotesId(null);
    }
  }

  async function handleSaveTrackingDetails(id: string) {
    const updated = await patchOpportunity(
      id,
      {
        deadline: deadlineDraft.trim() || null,
        submissionChannel: channelDraft,
        applicationUrl: appUrlDraft.trim() || null,
      },
      "Failed to save deadline and submission settings."
    );
    if (updated) {
      setEditingTrackId(null);
    }
  }

  async function handleToggleChecklistItem(
    item: SavedOpportunityItem,
    stepId: string
  ) {
    const nextChecklist: ChecklistItem[] = item.checklist.map((step) =>
      step.id === stepId ? { ...step, done: !step.done } : step
    );
    await patchOpportunity(
      item.id,
      { checklist: nextChecklist },
      "Failed to update checklist step."
    );
  }

  async function handleAddChecklistItem(item: SavedOpportunityItem) {
    const label = (checklistInputById[item.id] ?? "").trim();
    if (!label) {
      return;
    }
    const nextChecklist: ChecklistItem[] = [
      ...item.checklist,
      {
        id: `step_${Date.now()}_${item.checklist.length + 1}`,
        label,
        done: false,
      },
    ];
    const updated = await patchOpportunity(
      item.id,
      { checklist: nextChecklist },
      "Failed to add checklist item."
    );
    if (updated) {
      setChecklistInputById((prev) => ({ ...prev, [item.id]: "" }));
    }
  }

  async function handleRemoveChecklistItem(
    item: SavedOpportunityItem,
    stepId: string
  ) {
    const nextChecklist = item.checklist.filter((step) => step.id !== stepId);
    await patchOpportunity(
      item.id,
      { checklist: nextChecklist },
      "Failed to remove checklist step."
    );
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await apiFetch(`/api/opportunities/saved/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : "Failed to delete item."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleManualAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdding(true);
    setError(null);
    try {
      const data = await apiFetch<{ item: SavedOpportunityItem }>(
        "/api/opportunities/saved",
        {
          method: "POST",
          body: JSON.stringify({
            title: newTitle,
            organization: newOrg,
            deadline: newDeadline.trim() || null,
            submissionChannel: newChannel,
            applicationUrl: newAppUrl.trim() || null,
            sourceUrl: newUrl.trim() || null,
            descriptionSummary: newSummary.trim() || null,
            sourceName: "manual",
            status: "Discovered",
            checklist: [
              { id: "step_cv", label: "Review CV against requirements", done: false },
              { id: "step_submit", label: "Submit application before deadline", done: false },
            ],
          }),
        }
      );
      setItems((prev) => {
        const filtered = prev.filter((item) => item.id !== data.item.id);
        return [data.item, ...filtered];
      });
      setNewTitle("");
      setNewOrg("");
      setNewDeadline("");
      setNewChannel("web_form");
      setNewAppUrl("");
      setNewUrl("");
      setNewSummary("");
      setShowAddForm(false);
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Could not add opportunity."
      );
    } finally {
      setAdding(false);
    }
  }

  function formatDateDisplay(iso: string | null): string {
    if (!iso) return "";
    return iso.slice(0, 10);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Submission Tracker &amp; Deadlines
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Track deadlines, inspect job + application forms on demand, review
              missing details, and approve drafts before submitting.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            {showAddForm ? "Cancel" : "+ Add Opportunity"}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs font-medium text-slate-500">Total Saved</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">
              {items.length}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <p className="text-xs font-medium text-amber-800">
              Due Within 7 Days
            </p>
            <p className="mt-1 text-2xl font-semibold text-amber-900">
              {urgentCount}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
            <p className="text-xs font-medium text-rose-700">Overdue</p>
            <p className="mt-1 text-2xl font-semibold text-rose-900">
              {overdueCount}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <p className="text-xs font-medium text-emerald-800">Submitted</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-900">
              {submittedCount}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-4">
          <div className="flex flex-wrap gap-2">
            {(["All", ...PIPELINE_STATUSES] as const).map((tab) => {
              const count =
                tab === "All"
                  ? items.length
                  : items.filter((item) => item.status === tab).length;
              const active = filter === tab;

              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {tab} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Sort opportunities"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="deadline">Sort: Nearest Deadline</option>
              <option value="updated">Sort: Recently Updated</option>
            </select>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`rounded-md px-3 py-1 transition ${
                  viewMode === "cards"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode("deadlines")}
                className={`rounded-md px-3 py-1 transition ${
                  viewMode === "deadlines"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Deadline Table
              </button>
            </div>
          </div>
        </div>

        {showAddForm ? (
          <form
            onSubmit={handleManualAdd}
            className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Role title (e.g. Backend Intern)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                required
                value={newOrg}
                onChange={(e) => setNewOrg(e.target.value)}
                placeholder="Organization name"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="date"
                aria-label="Deadline date"
                value={newDeadline}
                onChange={(e) => setNewDeadline(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <select
                aria-label="Submission channel"
                value={newChannel}
                onChange={(e) =>
                  setNewChannel(e.target.value as SubmissionChannel)
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {SUBMISSION_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    Channel: {CHANNEL_LABELS[ch]}
                  </option>
                ))}
              </select>
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="Job posting link (optional)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={newAppUrl}
                onChange={(e) => setNewAppUrl(e.target.value)}
                placeholder="Application form URL or mailto:jobs@... (optional)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <textarea
              rows={2}
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Job description, required skills, or how to apply instructions (optional)..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={adding}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {adding ? "Saving..." : "Save to Pipeline"}
              </button>
            </div>
          </form>
        ) : null}

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        ) : null}
      </section>

      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No opportunities in this stage yet. Save matches from Discover or add
          one above.
        </div>
      ) : viewMode === "deadlines" ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Opportunity</th>
                <th className="px-4 py-3">Deadline</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Checklist</th>
                <th className="px-4 py-3">Prep Status</th>
                <th className="px-4 py-3">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleItems.map((item) => {
                const dl = getDeadlineSummary(
                  item.deadline,
                  item.status,
                  serverNowMs
                );
                const doneCount = item.checklist.filter((c) => c.done).length;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500">
                        {item.organization}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          URGENCY_BADGE_CLASSES[dl.urgency]
                        }`}
                      >
                        {dl.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          STATUS_BADGE_CLASSES[item.status as PipelineStatus] ??
                          STATUS_BADGE_CLASSES.Discovered
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {CHANNEL_LABELS[
                        (item.submissionChannel as SubmissionChannel) ??
                          "web_form"
                      ] ?? item.submissionChannel}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {item.checklist.length > 0
                        ? `${doneCount}/${item.checklist.length} done`
                        : "None"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.prepApproved ? (
                        <span className="font-medium text-emerald-700">
                          Approved
                        </span>
                      ) : item.prepPack ? (
                        <span className="font-medium text-amber-700">
                          Pending Approval
                        </span>
                      ) : (
                        <span className="text-slate-400">Not prepared</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {item.outcomeStage}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4">
          {visibleItems.map((item) => {
            const statusClass =
              STATUS_BADGE_CLASSES[item.status as PipelineStatus] ??
              STATUS_BADGE_CLASSES.Discovered;
            const dl = getDeadlineSummary(
              item.deadline,
              item.status,
              serverNowMs
            );
            const isBusy = busyId === item.id;
            const isPreparing = preparingId === item.id;
            const isEditingNotes = editingNotesId === item.id;
            const isEditingTrack = editingTrackId === item.id;
            const isPrepOpen = openPrepId === item.id;
            const doneCount = item.checklist.filter((c) => c.done).length;
            const prep = getActivePrep(item);
            const missingInputs = prep?.missing_student_inputs ?? [];
            const missingDraftState = missingProfileInputsById[item.id] ?? {};

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-slate-900">
                        {item.title}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass}`}
                      >
                        {item.status}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          URGENCY_BADGE_CLASSES[dl.urgency]
                        }`}
                      >
                        {dl.label}
                      </span>
                      {item.prepPack ? (
                        item.prepApproved ? (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                            Draft Approved
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                            Pending Your Approval
                          </span>
                        )
                      ) : null}
                      {item.sourceName ? (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                          {item.sourceName}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      {item.organization} · {item.opportunityType} ·{" "}
                      {CHANNEL_LABELS[
                        (item.submissionChannel as SubmissionChannel) ??
                          "web_form"
                      ] ?? item.submissionChannel}
                      {item.fitScore !== null
                        ? ` · ${Math.round(item.fitScore * 100)}% match`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Stage for ${item.title}`}
                      value={item.status}
                      disabled={isBusy}
                      onChange={(e) =>
                        handleStatusChange(
                          item.id,
                          e.target.value as PipelineStatus
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                    >
                      {PIPELINE_STATUSES.map((statusOption) => (
                        <option key={statusOption} value={statusOption}>
                          Stage: {statusOption}
                        </option>
                      ))}
                    </select>

                    {item.status === "Submitted" ? (
                      <select
                        aria-label={`Outcome for ${item.title}`}
                        value={item.outcomeStage}
                        disabled={isBusy}
                        onChange={(e) =>
                          handleOutcomeChange(
                            item.id,
                            e.target.value as OutcomeStage
                          )
                        }
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 focus:border-indigo-500 focus:outline-none"
                      >
                        {OUTCOME_STAGES.map((stage) => (
                          <option key={stage} value={stage}>
                            Outcome: {stage}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(item.id)}
                      className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                {item.submittedAt && item.status === "Submitted" ? (
                  <p className="text-xs font-medium text-emerald-700">
                    Submitted on {formatDateDisplay(item.submittedAt)} · Current
                    outcome: {item.outcomeStage}
                  </p>
                ) : null}

                {item.rationale ? (
                  <p className="text-sm text-slate-700">{item.rationale}</p>
                ) : null}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenPrepId((prev) =>
                        prev === item.id ? null : item.id
                      )
                    }
                    className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    {isPrepOpen
                      ? "Hide Application Prep"
                      : item.prepPack
                        ? "Review & Approve Prep"
                        : "Prepare Application"}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDetail({
                        title: item.title,
                        organization: item.organization,
                        opportunityType: item.opportunityType,
                        deadline: item.deadline,
                        sourceUrl: item.sourceUrl,
                        sourceName: item.sourceName,
                        descriptionSummary: item.descriptionSummary,
                        fitScore: item.fitScore,
                        eligibilityStatus: item.eligibilityStatus,
                        reasoning: item.rationale,
                      })
                    }
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    View Details
                  </button>

                  {item.applicationUrl ? (
                    <a
                      href={item.applicationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      Open Application Form
                    </a>
                  ) : null}

                  {item.sourceUrl ? (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-indigo-600 hover:underline"
                    >
                      Open Posting Link
                    </a>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      if (isEditingTrack) {
                        setEditingTrackId(null);
                      } else {
                        setEditingTrackId(item.id);
                        setDeadlineDraft(item.deadline ?? "");
                        setChannelDraft(
                          (item.submissionChannel as SubmissionChannel) ||
                            "web_form"
                        );
                        setAppUrlDraft(item.applicationUrl ?? "");
                      }
                    }}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                  >
                    {isEditingTrack
                      ? "Close Submission Settings"
                      : "Edit Deadline & Submission Link"}
                  </button>
                </div>

                {isPrepOpen ? (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          On-Demand Application Prep Agent
                        </h3>
                        <p className="text-xs text-slate-600">
                          Reads the job posting, follows the Apply link/form if
                          available, uses your CV, GitHub &amp; LinkedIn, and asks
                          you to fill any missing items before approval.
                        </p>
                      </div>
                      {item.prepGeneratedAt ? (
                        <span className="text-[11px] font-medium text-slate-500">
                          Prepared {formatDateDisplay(item.prepGeneratedAt)}
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700">
                        Paste form questions or email instructions (optional —
                        used automatically if the portal blocks direct reading)
                      </label>
                      <textarea
                        rows={3}
                        value={formTextById[item.id] ?? ""}
                        onChange={(e) =>
                          setFormTextById((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="e.g. Q1: Why do you want this role? Q2: Link your GitHub project..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={mergeStepsById[item.id] ?? true}
                            onChange={(e) =>
                              setMergeStepsById((prev) => ({
                                ...prev,
                                [item.id]: e.target.checked,
                              }))
                            }
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          Add agent action steps to Readiness Checklist below
                        </label>
                        <button
                          type="button"
                          disabled={isPreparing}
                          onClick={() => void handlePrepareApplication(item.id)}
                          className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {isPreparing
                            ? "Inspecting job & form..."
                            : item.prepPack
                              ? "Regenerate Prep Pack"
                              : "Run Application Prep"}
                        </button>
                      </div>
                    </div>

                    {prep ? (
                      <div className="space-y-4 border-t border-indigo-200/70 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-700">
                            {prep.inspection_note}
                          </span>
                          <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                            {DRAFT_KIND_LABELS[prep.draft_kind] ??
                              prep.draft_kind}
                          </span>
                        </div>

                        {prep.eligibility_preflight ? (
                          <div
                            className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                              prep.eligibility_preflight.outcome ===
                              "NOT_ELIGIBLE"
                                ? "border-rose-200 bg-rose-50 text-rose-950"
                                : prep.eligibility_preflight.outcome ===
                                    "ELIGIBLE"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                                  : "border-amber-200 bg-amber-50 text-amber-950"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold">
                                Eligibility Pre-Flight:{" "}
                                {prep.eligibility_preflight.outcome ===
                                "NOT_ELIGIBLE"
                                  ? "Mandatory Blocker Detected"
                                  : prep.eligibility_preflight.outcome ===
                                      "ELIGIBLE"
                                    ? "Ready to Prepare"
                                    : "Verification Recommended"}
                              </span>
                              {prep.eligibility_preflight.outcome !==
                              "ELIGIBLE" ? (
                                <Link
                                  href="/profile"
                                  className="font-medium underline hover:opacity-80"
                                >
                                  Review Profile & Verification →
                                </Link>
                              ) : null}
                            </div>
                            <p>{prep.eligibility_preflight.advice}</p>
                            {prep.eligibility_preflight.blocking_reasons
                              .length > 0 ? (
                              <ul className="list-disc pl-4 space-y-0.5 font-medium">
                                {prep.eligibility_preflight.blocking_reasons.map(
                                  (reason) => (
                                    <li key={reason}>{reason}</li>
                                  )
                                )}
                              </ul>
                            ) : null}
                            {prep.eligibility_preflight.confirmation_prompts
                              .length > 0 ? (
                              <ul className="list-disc pl-4 space-y-0.5">
                                {prep.eligibility_preflight.confirmation_prompts.map(
                                  (prompt) => (
                                    <li key={prompt}>{prompt}</li>
                                  )
                                )}
                              </ul>
                            ) : null}
                            {prep.eligibility_preflight.conflict_warnings
                              .length > 0 ? (
                              <ul className="list-disc pl-4 space-y-0.5">
                                {prep.eligibility_preflight.conflict_warnings.map(
                                  (warning) => (
                                    <li key={warning}>{warning}</li>
                                  )
                                )}
                              </ul>
                            ) : null}
                          </div>
                        ) : null}

                        {prep.applying_format || prep.action_steps.length > 0 ? (
                          <div className="rounded-lg border border-indigo-200 bg-white p-3 space-y-2 text-xs">
                            {prep.applying_format ? (
                              <p className="text-slate-800">
                                <span className="font-semibold text-indigo-700">
                                  Detected Applying Format:{" "}
                                </span>
                                {prep.applying_format}
                              </p>
                            ) : null}
                            {prep.action_steps.length > 0 ? (
                              <div>
                                <p className="font-semibold text-slate-700">
                                  Step-by-step action plan:
                                </p>
                                <ol className="mt-1 list-decimal pl-4 space-y-0.5 text-slate-600">
                                  {prep.action_steps.map((step) => (
                                    <li key={step}>{step}</li>
                                  ))}
                                </ol>
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {prep.used_profile_assets &&
                        prep.used_profile_assets.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-medium text-slate-600">
                              Profile assets used:
                            </span>
                            {prep.used_profile_assets.map((asset) => (
                              <span
                                key={asset}
                                className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-emerald-800"
                              >
                                {asset}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {prep.evidence_citations &&
                        prep.evidence_citations.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-medium text-slate-600">
                              Evidence grounded:
                            </span>
                            {prep.evidence_citations.map((citation) => (
                              <span
                                key={citation}
                                className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-indigo-800"
                              >
                                {citation}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {/* Missing Profile Details Prompt + Inline Save */}
                        {missingInputs.length > 0 ? (
                          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-3 text-xs text-amber-950">
                            <div>
                              <p className="font-semibold">
                                Missing details needed from you — complete below
                                and update draft:
                              </p>
                              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                                {missingInputs.map((m) => (
                                  <li key={`${m.key}-${m.label}`}>
                                    <strong>{m.label}:</strong> {m.why_needed}
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {missingInputs.some(
                              (m) =>
                                m.key === "github_url" ||
                                m.key === "linkedin_url" ||
                                m.key === "cv_summary"
                            ) ? (
                              <div className="space-y-2 border-t border-amber-200 pt-2.5">
                                {missingInputs.some(
                                  (m) => m.key === "github_url"
                                ) ? (
                                  <input
                                    type="url"
                                    value={missingDraftState.githubUrl ?? ""}
                                    onChange={(e) =>
                                      setMissingProfileInputsById((prev) => ({
                                        ...prev,
                                        [item.id]: {
                                          ...prev[item.id],
                                          githubUrl: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Add your GitHub URL (https://github.com/...)"
                                    className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                  />
                                ) : null}
                                {missingInputs.some(
                                  (m) => m.key === "linkedin_url"
                                ) ? (
                                  <input
                                    type="url"
                                    value={missingDraftState.linkedinUrl ?? ""}
                                    onChange={(e) =>
                                      setMissingProfileInputsById((prev) => ({
                                        ...prev,
                                        [item.id]: {
                                          ...prev[item.id],
                                          linkedinUrl: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Add your LinkedIn URL (https://linkedin.com/in/...)"
                                    className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                  />
                                ) : null}
                                {missingInputs.some(
                                  (m) => m.key === "cv_summary"
                                ) ? (
                                  <textarea
                                    rows={2}
                                    value={missingDraftState.cvText ?? ""}
                                    onChange={(e) =>
                                      setMissingProfileInputsById((prev) => ({
                                        ...prev,
                                        [item.id]: {
                                          ...prev[item.id],
                                          cvText: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Paste key CV project bullets or highlights..."
                                    className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                  />
                                ) : null}
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    disabled={isPreparing}
                                    onClick={() =>
                                      void handleSaveMissingProfileAndRegenerate(
                                        item.id
                                      )
                                    }
                                    className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-50"
                                  >
                                    {isPreparing
                                      ? "Updating..."
                                      : "Save to Profile & Update Draft"}
                                  </button>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {prep.missing_info_warnings.length > 0 ? (
                          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 space-y-1">
                            <p className="font-semibold">
                              Review notes before approval:
                            </p>
                            <ul className="list-disc pl-4 space-y-0.5">
                              {prep.missing_info_warnings.map((w) => (
                                <li key={w}>{w}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {/* Editable Draft Box */}
                        <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-800">
                              Editable Draft (review &amp; customize before
                              approval)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyDraft(
                                  item.id,
                                  prep.email_subject
                                    ? `Subject: ${prep.email_subject}\n\n${prep.draft_text}`
                                    : prep.draft_text
                                )
                              }
                              className="rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                            >
                              {copiedId === item.id ? "Copied!" : "Copy Draft"}
                            </button>
                          </div>

                          {prep.email_subject !== null ||
                          prep.detected_channel === "email" ? (
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600">
                                Email Subject
                              </label>
                              <input
                                type="text"
                                value={prep.email_subject ?? ""}
                                onChange={(e) =>
                                  setDraftEditsById((prev) => ({
                                    ...prev,
                                    [item.id]: {
                                      ...prep,
                                      email_subject: e.target.value,
                                    },
                                  }))
                                }
                                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                              />
                            </div>
                          ) : null}

                          <div>
                            <label className="block text-[11px] font-medium text-slate-600">
                              Draft Body
                            </label>
                            <textarea
                              rows={6}
                              value={prep.draft_text}
                              onChange={(e) =>
                                setDraftEditsById((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...prep,
                                    draft_text: e.target.value,
                                  },
                                }))
                              }
                              className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs leading-relaxed text-slate-900"
                            />
                          </div>
                        </div>

                        {prep.form_qa.length > 0 ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-800">
                                Application Form Questions &amp; Copy-Paste
                                Answers ({prep.form_qa.length})
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  const allQa = prep.form_qa
                                    .map(
                                      (qa, qIdx) =>
                                        `Q${qIdx + 1}: ${qa.question}\n${qa.suggested_answer}`
                                    )
                                    .join("\n\n");
                                  void handleCopyDraft(
                                    `${item.id}-all-qa`,
                                    allQa
                                  );
                                }}
                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                {copiedId === `${item.id}-all-qa`
                                  ? "Copied All Q&A!"
                                  : "Copy All Q&A"}
                              </button>
                            </div>

                            {prep.form_qa.map((qa, idx) => {
                              const status =
                                qa.field_status ??
                                (qa.needs_student_input
                                  ? "needs_input"
                                  : "ready");
                              const qaCopyKey = `${item.id}-qa-${idx}`;

                              return (
                                <div
                                  key={`${qa.question}-${idx}`}
                                  className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-medium text-slate-900">
                                      {idx + 1}. {qa.question}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {status === "ready" ? (
                                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                          Ready to Copy
                                        </span>
                                      ) : status === "human_action" ? (
                                        <span className="rounded-full bg-slate-100 border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-800">
                                          Do This Yourself
                                        </span>
                                      ) : (
                                        <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                          Needs Your Input
                                        </span>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopyDraft(
                                            qaCopyKey,
                                            qa.suggested_answer
                                          )
                                        }
                                        className="rounded-md border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                                      >
                                        {copiedId === qaCopyKey
                                          ? "Copied!"
                                          : "Copy Answer"}
                                      </button>
                                    </div>
                                  </div>

                                  {qa.human_instruction ? (
                                    <p className="rounded-md bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-700">
                                      <strong>Instruction:</strong>{" "}
                                      {qa.human_instruction}
                                    </p>
                                  ) : null}

                                  <textarea
                                    rows={2}
                                    value={qa.suggested_answer}
                                    onChange={(e) =>
                                      setDraftEditsById((prev) => {
                                        const nextQa = prep.form_qa.map(
                                          (entry, qIdx) =>
                                            qIdx === idx
                                              ? {
                                                  ...entry,
                                                  suggested_answer:
                                                    e.target.value,
                                                }
                                              : entry
                                        );
                                        return {
                                          ...prev,
                                          [item.id]: {
                                            ...prep,
                                            form_qa: nextQa,
                                          },
                                        };
                                      })
                                    }
                                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800"
                                  />
                                  {qa.evidence_used ? (
                                    <p className="text-[11px] text-indigo-700">
                                      Evidence: {qa.evidence_used}
                                    </p>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        ) : null}

                        {/* Human Approval Gate */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                          <div className="text-xs">
                            {item.prepApproved ? (
                              <span className="font-medium text-emerald-700">
                                Approved by you
                                {item.prepApprovedAt
                                  ? ` on ${formatDateDisplay(item.prepApprovedAt)}`
                                  : ""}
                                . Ready to copy and submit.
                              </span>
                            ) : (
                              <span className="font-medium text-amber-800">
                                Human approval required: review your links,
                                missing inputs, and draft text before approving.
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleApprovePrep(
                                  item,
                                  item.prepApproved
                                )
                              }
                              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                            >
                              Save Edits
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleApprovePrep(item, !item.prepApproved)
                              }
                              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${
                                item.prepApproved
                                  ? "bg-slate-700 hover:bg-slate-800"
                                  : "bg-emerald-600 hover:bg-emerald-700"
                              }`}
                            >
                              {item.prepApproved
                                ? "Revoke Approval"
                                : "Approve Draft & Mark Ready"}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {isEditingTrack ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Deadline (YYYY-MM-DD)
                        </label>
                        <input
                          type="date"
                          value={deadlineDraft}
                          onChange={(e) => setDeadlineDraft(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Submission Channel
                        </label>
                        <select
                          value={channelDraft}
                          onChange={(e) =>
                            setChannelDraft(e.target.value as SubmissionChannel)
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        >
                          {SUBMISSION_CHANNELS.map((ch) => (
                            <option key={ch} value={ch}>
                              {CHANNEL_LABELS[ch]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Application Form / Email URL
                        </label>
                        <input
                          type="text"
                          value={appUrlDraft}
                          onChange={(e) => setAppUrlDraft(e.target.value)}
                          placeholder="https://... or mailto:..."
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingTrackId(null)}
                        className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveTrackingDetails(item.id)}
                        className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        Save Settings
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Readiness Checklist
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {doneCount} / {item.checklist.length} completed
                    </span>
                  </div>

                  {item.checklist.length > 0 ? (
                    <ul className="space-y-1.5">
                      {item.checklist.map((step) => (
                        <li
                          key={step.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        >
                          <label className="flex items-center gap-2 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={step.done}
                              disabled={isBusy}
                              onChange={() =>
                                void handleToggleChecklistItem(item, step.id)
                              }
                              className="rounded border-slate-300 text-indigo-600"
                            />
                            <span
                              className={
                                step.done
                                  ? "text-slate-400 line-through"
                                  : "text-slate-800"
                              }
                            >
                              {step.label}
                            </span>
                          </label>
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Remove ${step.label}`}
                            onClick={() =>
                              void handleRemoveChecklistItem(item, step.id)
                            }
                            className="text-[11px] text-slate-400 hover:text-rose-600"
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={checklistInputById[item.id] ?? ""}
                      onChange={(e) =>
                        setChecklistInputById((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleAddChecklistItem(item);
                        }
                      }}
                      placeholder="Add checklist step (e.g. Attach transcript, Email referee)..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={
                        isBusy || !(checklistInputById[item.id] ?? "").trim()
                      }
                      onClick={() => void handleAddChecklistItem(item)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      + Add step
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  {isEditingNotes ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        placeholder="Add application notes, referral contacts, or reminders..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveNotes(item.id)}
                          className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                        >
                          Save Notes
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingNotesId(null)}
                          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-4">
                      <p className="text-xs text-slate-600">
                        {item.notes
                          ? `Notes: ${item.notes}`
                          : "No application notes yet."}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNotesId(item.id);
                          setNotesDraft(item.notes);
                        }}
                        className="shrink-0 text-xs font-medium text-indigo-600 hover:underline"
                      >
                        {item.notes ? "Edit Notes" : "Add Notes"}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <OpportunityDetailDrawer
        item={selectedDetail}
        onClose={() => setSelectedDetail(null)}
      />
    </div>
  );
}
