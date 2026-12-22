"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { useEventStream } from "@/hooks/use-event-stream";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type {
  DocumentsCenterResponse,
  ProfileEvidenceDto,
  UploadedDocumentDto,
} from "@/lib/services/document-service";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import type { DocumentKind } from "@/lib/types/ai";
import {
  CATEGORY_LABELS,
  buildEditedPayload,
  getEditableTextFromValue,
  verificationStatusDisplay,
} from "@/components/profile/profile-helpers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  FormField,
  UI_INPUT_CLASS,
  UI_SELECT_CLASS,
} from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";
import { ListRow } from "@/components/ui/list-row";
import { LiveSteps } from "@/components/ui/live-steps";
import { Section } from "@/components/ui/section";
import { StatusPill } from "@/components/ui/status-pill";

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.7} className="h-5 w-5" aria-hidden="true">
      <path d="M8 10.5V3.5m0 0L5 6.5m3-3 3 3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 12.5h10" strokeLinecap="round" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} className="h-5 w-5" aria-hidden="true">
      <path d="M4 2.5h5l3 3v8H4v-11Z" strokeLinejoin="round" />
      <path d="M9 2.5v3h3" strokeLinejoin="round" />
    </svg>
  );
}

export function ProfileDocumentsTab({
  documents,
  evidences,
  onDocumentsChange,
  onEvidencesChange,
  onProfileUpdated,
  onNotify,
}: {
  documents: UploadedDocumentDto[];
  evidences: ProfileEvidenceDto[];
  onDocumentsChange: (next: UploadedDocumentDto[]) => void;
  onEvidencesChange: (next: ProfileEvidenceDto[]) => void;
  onProfileUpdated: (profile: CandidateProfileDto) => void;
  onNotify: (msg: string) => void;
}) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentKind, setDocumentKind] = useState<DocumentKind>("cv");
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const docStream = useEventStream();
  const uploading = docStream.isStreaming;
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraftText, setEditDraftText] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<UploadedDocumentDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showConfirmed, setShowConfirmed] = useState(false);
  const [bulkBusyKey, setBulkBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null);
    setSelectedFile(e.target.files?.[0] ?? null);
  }

  function clearSelectedFile() {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    setErrorMsg(null);
    const file = e.dataTransfer.files?.[0] ?? null;
    if (file) setSelectedFile(file);
  }

  async function uploadSelectedFile(e?: FormEvent) {
    e?.preventDefault();
    if (!selectedFile) {
      setErrorMsg("Choose a PDF or DOCX file first.");
      return;
    }
    setErrorMsg(null);
    const fileName = selectedFile.name;
    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("documentKind", documentKind);

    await docStream.start({
      url: "/api/profile/documents/stream",
      body: formData,
      onDone: async () => {
        try {
          const fresh = await apiFetch<DocumentsCenterResponse>(
            "/api/profile/documents",
            { method: "GET" }
          );
          onDocumentsChange(fresh.documents);
          onEvidencesChange(fresh.evidences);
          setSelectedFile(null);
          onNotify(`Extracted evidence suggestions from ${fileName}.`);
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Could not refresh extracted evidence."
          );
        }
      },
    });
  }

  async function confirmDeleteDoc() {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/profile/documents/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      onDocumentsChange(documents.filter((d) => d.id !== deleteTarget.id));
      onEvidencesChange(
        evidences.filter(
          (ev) =>
            !(
              ev.documentId === deleteTarget.id &&
              ev.status === "document_extracted"
            )
        )
      );
      onNotify(`Deleted ${deleteTarget.fileName}.`);
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError ? err.message : "Could not delete document."
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleReview(
    ev: ProfileEvidenceDto,
    action: "confirm" | "edit_and_confirm" | "reject"
  ) {
    setReviewingId(ev.id);
    setErrorMsg(null);
    const previousEvidences = evidences;
    const optimisticStatus = action === "reject" ? "rejected" : "user_confirmed";
    onEvidencesChange(
      evidences.map((item) =>
        item.id === ev.id ? { ...item, status: optimisticStatus } : item
      )
    );
    setEditingId(null);
    setEditDraftText("");
    try {
      const payload =
        action === "edit_and_confirm"
          ? { action, ...buildEditedPayload(ev.category, ev.value, editDraftText) }
          : { action };
      const data = await apiFetch<{
        evidence: ProfileEvidenceDto;
        profile: CandidateProfileDto;
      }>(`/api/profile/evidence/${encodeURIComponent(ev.id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      onEvidencesChange(
        previousEvidences.map((item) => (item.id === ev.id ? data.evidence : item))
      );
      if (action !== "reject") {
        onProfileUpdated(data.profile);
        onNotify(`Confirmed: ${data.evidence.displayLabel}`);
      } else {
        onNotify(`Rejected: ${ev.displayLabel}`);
      }
    } catch (err) {
      onEvidencesChange(previousEvidences);
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not save your review decision."
      );
    } finally {
      setReviewingId(null);
    }
  }

  async function handleBulkReview(
    items: ProfileEvidenceDto[],
    action: "confirm" | "reject",
    groupKey: string,
    groupLabel: string
  ) {
    if (items.length === 0) return;
    setBulkBusyKey(groupKey);
    setErrorMsg(null);
    const ids = items.map((item) => item.id);
    const idSet = new Set(ids);
    const previousEvidences = evidences;
    const optimisticStatus = action === "reject" ? "rejected" : "user_confirmed";
    onEvidencesChange(
      evidences.map((item) =>
        idSet.has(item.id) ? { ...item, status: optimisticStatus } : item
      )
    );
    try {
      const data = await apiFetch<{
        evidences: ProfileEvidenceDto[];
        profile: CandidateProfileDto;
      }>("/api/profile/evidence/bulk", {
        method: "POST",
        body: JSON.stringify({ ids, action }),
      });
      const updatedMap = new Map(data.evidences.map((e) => [e.id, e]));
      onEvidencesChange(
        previousEvidences.map((item) => updatedMap.get(item.id) ?? item)
      );
      if (action === "confirm") {
        onProfileUpdated(data.profile);
        onNotify(`Confirmed ${data.evidences.length} ${groupLabel} items.`);
      } else {
        onNotify(`Rejected ${data.evidences.length} ${groupLabel} items.`);
      }
    } catch (err) {
      onEvidencesChange(previousEvidences);
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not save bulk review decision."
      );
    } finally {
      setBulkBusyKey(null);
    }
  }

  const pending = evidences.filter((e) => e.status === "document_extracted");
  const confirmed = evidences.filter(
    (e) => e.status === "user_confirmed" || e.status === "verified"
  );

  return (
    <div className="space-y-5">
      {errorMsg ? (
        <InlineStatus
          variant="error"
          message={errorMsg}
          actionLabel={selectedFile ? "Retry upload" : undefined}
          onAction={selectedFile ? () => void uploadSelectedFile() : undefined}
        />
      ) : null}

      <Section
        title="Upload CV or supporting document"
        helperText="PDF or DOCX up to 10 MB. Stored privately for your account; nothing overwrites your profile until you confirm."
      >
        <form onSubmit={uploadSelectedFile} className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`rounded-[12px] border border-dashed p-5 transition-colors sm:p-6 ${
                dragging
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border-strong)] bg-[var(--surface-muted)]"
              }`}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border ${
                    selectedFile
                      ? "border-[var(--status-matched-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)]"
                  }`}
                >
                  {selectedFile ? <FileIcon /> : <UploadIcon />}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--ink)]">
                    {selectedFile ? selectedFile.name : "Drop your PDF or DOCX here"}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                    {selectedFile
                      ? `${formatFileSize(selectedFile.size)} · Ready to extract`
                      : "or choose a file from your device"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-muted)] focus-within:ring-2 focus-within:ring-[var(--accent)] sm:min-h-[38px]">
                    {selectedFile ? "Change file" : "Choose file"}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={handleFileInput}
                      className="sr-only"
                      aria-label="Choose PDF or DOCX file"
                    />
                  </label>
                  {selectedFile ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-[44px] sm:min-h-[38px]"
                      onClick={clearSelectedFile}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>

              <p className="mt-4 border-t border-[var(--border)] pt-3 text-[11px] text-[var(--ink-muted)]">
                Supported: .pdf, .docx · Max 10 MB · Private to your account
              </p>
            </div>

            <div className="flex flex-col rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4">
              <label
                htmlFor="document-kind"
                className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]"
              >
                Document type
              </label>
              <select
                id="document-kind"
                value={documentKind}
                onChange={(e) => setDocumentKind(e.target.value as DocumentKind)}
                className={`${UI_SELECT_CLASS} mt-2`}
              >
                <option value="cv">CV / Resume</option>
                <option value="transcript">Transcript</option>
                <option value="certificate">Certificate</option>
                <option value="other">Other</option>
              </select>
              <p className="mt-3 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                CVs are parsed for experience, skills, education, and achievements.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                How it works
              </span>
              <span>Upload → review suggestions → confirm to profile</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                variant="primary"
                className="min-h-[44px] sm:min-h-[38px]"
                disabled={uploading || !selectedFile}
              >
                {uploading ? "Extracting live..." : "Extract suggestions"}
              </Button>
              {uploading ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-[44px] sm:min-h-[38px]"
                  onClick={() => docStream.stop()}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
          </div>

          {docStream.status === "error" && docStream.error ? (
            <InlineStatus
              variant="error"
              message={docStream.error.message}
              actionLabel={selectedFile ? "Retry" : undefined}
              onAction={selectedFile ? () => void uploadSelectedFile() : undefined}
            />
          ) : null}

          {docStream.status !== "idle" &&
          (docStream.isStreaming || docStream.steps.length > 0) ? (
            <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4">
              <LiveSteps
                steps={
                  docStream.steps.length > 0
                    ? docStream.steps
                    : [
                        {
                          id: "parse",
                          label: "Uploading and reading document pages...",
                          status: "running",
                        },
                      ]
                }
                variant="timeline"
              />
            </div>
          ) : null}
        </form>
      </Section>

      {pending.length > 0 ? (() => {
        const GROUP_DEFS: Array<{
          key: string;
          title: string;
          categories: ReadonlySet<string>;
        }> = [
          {
            key: "background",
            title: "Role & Background",
            categories: new Set(["target_role", "location", "education_level", "graduation_year"]),
          },
          { key: "skills", title: "Skills", categories: new Set(["skill"]) },
          { key: "education", title: "Education", categories: new Set(["education"]) },
          { key: "experience", title: "Experience", categories: new Set(["experience"]) },
          { key: "projects", title: "Projects", categories: new Set(["project"]) },
          {
            key: "extras",
            title: "Languages, Certifications & Achievements",
            categories: new Set(["language", "certification", "achievement"]),
          },
        ];
        const grouped = GROUP_DEFS.map((g) => ({
          ...g,
          items: pending.filter((ev) => g.categories.has(ev.category)),
        })).filter((g) => g.items.length > 0);
        const assignedIds = new Set(grouped.flatMap((g) => g.items.map((i) => i.id)));
        const uncategorized = pending.filter((ev) => !assignedIds.has(ev.id));
        if (uncategorized.length > 0) {
          grouped.push({
            key: "other",
            title: "Other",
            categories: new Set(),
            items: uncategorized,
          });
        }

        return (
          <Section
            title={`Suggestions awaiting review (${pending.length})`}
            helperText="Grouped by category — confirm everything at once, one group at a time, or review individually."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={bulkBusyKey !== null}
                  onClick={() =>
                    void handleBulkReview(pending, "confirm", "all", "suggested")
                  }
                >
                  {bulkBusyKey === "all"
                    ? "Confirming..."
                    : `Confirm all (${pending.length})`}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={bulkBusyKey !== null}
                  onClick={() =>
                    void handleBulkReview(pending, "reject", "all-reject", "suggested")
                  }
                >
                  Reject all
                </Button>
              </div>
            }
          >
            <div className="space-y-4">
              {grouped.map((group) => (
                <div
                  key={group.key}
                  className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink)]">
                      {group.title}{" "}
                      <span className="tabular-mono text-[var(--ink-muted)]">
                        ({group.items.length})
                      </span>
                    </h4>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={bulkBusyKey !== null}
                        onClick={() =>
                          void handleBulkReview(
                            group.items,
                            "confirm",
                            group.key,
                            group.title.toLowerCase()
                          )
                        }
                      >
                        {bulkBusyKey === group.key
                          ? "Confirming..."
                          : `Confirm ${group.title} (${group.items.length})`}
                      </Button>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {group.items.map((ev) => {
                      const sourceDisplay = verificationStatusDisplay(ev.status);
                      const isEditing = editingId === ev.id;
                      const canEditInline =
                        getEditableTextFromValue(ev.category, ev.value) !== "";

                      return (
                        <div
                          key={ev.id}
                          className="p-3.5 space-y-2 text-xs min-w-0 break-words"
                        >
                          {ev.conflict?.hasConflict ? (
                            <InlineStatus
                              variant="warning"
                              title="Profile value differs"
                              message={`Current "${ev.conflict.currentValue}" vs document "${ev.conflict.suggestedValue}".`}
                            />
                          ) : null}

                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                                {CATEGORY_LABELS[ev.category] ?? ev.category}
                                {ev.pageNumber ? ` · Page ${ev.pageNumber}` : ""}
                              </span>
                              <p className="text-sm font-semibold text-[var(--ink)]">
                                {ev.displayLabel}
                              </p>
                            </div>
                            <StatusPill
                              token={sourceDisplay.token}
                              label={sourceDisplay.label}
                            />
                          </div>

                          {ev.evidenceSnippet ? (
                            <blockquote className="rounded-[6px] border-l-2 border-[var(--border-strong)] bg-[var(--surface-muted)] px-3 py-1.5 italic text-[var(--ink-secondary)]">
                              &ldquo;{ev.evidenceSnippet}&rdquo;
                            </blockquote>
                          ) : null}

                          {isEditing ? (
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                              <div className="min-w-0 flex-1">
                                <FormField label="Edit value" htmlFor={`edit-${ev.id}`}>
                                  <input
                                    id={`edit-${ev.id}`}
                                    type="text"
                                    autoFocus
                                    value={editDraftText}
                                    onChange={(e) => setEditDraftText(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        void handleReview(ev, "edit_and_confirm");
                                      } else if (e.key === "Escape") {
                                        setEditingId(null);
                                      }
                                    }}
                                    className={UI_INPUT_CLASS}
                                  />
                                </FormField>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={reviewingId === ev.id || !editDraftText.trim()}
                                  onClick={() => void handleReview(ev, "edit_and_confirm")}
                                >
                                  Save &amp; confirm
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setEditingId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                className="min-h-[36px] sm:min-h-[30px]"
                                disabled={reviewingId === ev.id || bulkBusyKey !== null}
                                onClick={() => void handleReview(ev, "confirm")}
                              >
                                Confirm
                              </Button>
                              {canEditInline ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="min-h-[36px] sm:min-h-[30px]"
                                  onClick={() => {
                                    setEditingId(ev.id);
                                    setEditDraftText(
                                      getEditableTextFromValue(ev.category, ev.value)
                                    );
                                  }}
                                >
                                  Edit
                                </Button>
                              ) : null}
                              <Button
                                variant="ghost"
                                size="sm"
                                className="min-h-[36px] sm:min-h-[30px]"
                                disabled={reviewingId === ev.id || bulkBusyKey !== null}
                                onClick={() => void handleReview(ev, "reject")}
                              >
                                Reject
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        );
      })() : null}

      {documents.length > 0 ? (
        <Section
          title={`Uploaded documents (${documents.length})`}
          action={
            confirmed.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowConfirmed((s) => !s)}
              >
                {showConfirmed
                  ? "Hide confirmed"
                  : `Show confirmed (${confirmed.length})`}
              </Button>
            ) : null
          }
        >
          <div className="divide-y divide-[var(--border)]">
            {documents.map((doc) => (
              <ListRow
                key={doc.id}
                title={doc.fileName}
                meta={`${doc.documentKind.toUpperCase()} · ${doc.pageCount} page(s) · ${Math.round(doc.byteSize / 1024)} KB`}
                status={<Badge>{doc.extractionStatus}</Badge>}
                trailing={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(doc)}
                  >
                    Delete
                  </Button>
                }
              />
            ))}
          </div>

          {showConfirmed && confirmed.length > 0 ? (
            <div className="mt-4 border-t border-[var(--border)] pt-3 divide-y divide-[var(--border)]">
              {confirmed.map((ev) => {
                const disp = verificationStatusDisplay(ev.status);
                return (
                  <ListRow
                    key={ev.id}
                    title={ev.displayLabel}
                    meta={CATEGORY_LABELS[ev.category] ?? ev.category}
                    status={<StatusPill token={disp.token} label={disp.label} />}
                  />
                );
              })}
            </div>
          ) : null}
        </Section>
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete uploaded document?"
        description={
          deleteTarget
            ? `"${deleteTarget.fileName}" and its unreviewed extracted suggestions will be removed from private storage. Attributes you already confirmed stay on your profile.`
            : ""
        }
        confirmLabel="Delete document"
        busy={deleting}
        onConfirm={() => void confirmDeleteDoc()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
