"use client";

import { useState, type FormEvent } from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import {
  PIPELINE_STATUSES,
  type PipelineStatus,
} from "@/lib/types/pipeline";
import {
  OpportunityDetailDrawer,
  type OpportunityDetailData,
} from "@/components/opportunity-detail-drawer";

export interface SavedOpportunityItem {
  id: string;
  title: string;
  organization: string;
  opportunityType: string;
  deadline: string | null;
  sourceUrl: string | null;
  sourceName: string | null;
  descriptionSummary: string | null;
  fitScore: number | null;
  eligibilityStatus: string | null;
  rationale: string | null;
  status: string;
  notes: string;
  updatedAt: string;
}

const STATUS_BADGE_CLASSES: Record<PipelineStatus, string> = {
  Discovered: "bg-slate-100 text-slate-700",
  Ready: "bg-amber-50 text-amber-800 border border-amber-200",
  Submitted: "bg-emerald-50 text-emerald-700 border border-emerald-200",
};

export function PipelineBoard({
  initialItems,
}: {
  initialItems: SavedOpportunityItem[];
}) {
  const [items, setItems] = useState<SavedOpportunityItem[]>(initialItems);
  const [filter, setFilter] = useState<"All" | PipelineStatus>("All");
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<OpportunityDetailData | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newOrg, setNewOrg] = useState("");
  const [newDeadline, setNewDeadline] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [adding, setAdding] = useState(false);

  const visibleItems =
    filter === "All" ? items : items.filter((item) => item.status === filter);

  async function handleStatusChange(id: string, nextStatus: PipelineStatus) {
    setBusyId(id);
    setError(null);
    try {
      const data = await apiFetch<{ item: SavedOpportunityItem }>(
        `/api/opportunities/saved/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setItems((prev) =>
        prev.map((item) => (item.id === id ? data.item : item))
      );
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : "Failed to update status."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveNotes(id: string) {
    setBusyId(id);
    setError(null);
    try {
      const data = await apiFetch<{ item: SavedOpportunityItem }>(
        `/api/opportunities/saved/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ notes: notesDraft }),
        }
      );
      setItems((prev) =>
        prev.map((item) => (item.id === id ? data.item : item))
      );
      setEditingNotesId(null);
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : "Failed to save notes."
      );
    } finally {
      setBusyId(null);
    }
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
            sourceUrl: newUrl.trim() || null,
            sourceName: "manual",
            status: "Discovered",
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
      setNewUrl("");
      setShowAddForm(false);
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : "Could not add opportunity."
      );
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Application Pipeline
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Track saved opportunities from Discovered to Ready to Submitted.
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

        <div className="mt-5 flex flex-wrap gap-2">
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

        {showAddForm ? (
          <form
            onSubmit={handleManualAdd}
            className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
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
                placeholder="Organization (e.g. Stripe)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={newDeadline}
                onChange={(e) => setNewDeadline(e.target.value)}
                placeholder="Deadline YYYY-MM-DD (optional)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="Posting URL (optional)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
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
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        ) : null}
      </section>

      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No opportunities in this stage yet. Save matches from Discover or add one above.
        </div>
      ) : (
        <div className="grid gap-4">
          {visibleItems.map((item) => {
            const statusClass =
              STATUS_BADGE_CLASSES[item.status as PipelineStatus] ??
              STATUS_BADGE_CLASSES.Discovered;
            const isBusy = busyId === item.id;
            const isEditingNotes = editingNotesId === item.id;

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3"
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
                      {item.sourceName ? (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                          {item.sourceName}
                        </span>
                      ) : null}
                      {item.eligibilityStatus ? (
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                          {item.eligibilityStatus}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {item.organization} | {item.opportunityType}
                      {item.deadline ? ` | Deadline: ${item.deadline}` : ""}
                      {item.fitScore !== null
                        ? ` | ${Math.round(item.fitScore * 100)}% match`
                        : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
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
                          {statusOption}
                        </option>
                      ))}
                    </select>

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

                {item.rationale ? (
                  <p className="text-sm text-slate-700">{item.rationale}</p>
                ) : null}

                <div className="flex flex-wrap items-center gap-4">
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
