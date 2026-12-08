"use client";

import { useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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
import { EmptyState } from "@/components/ui/empty-state";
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
  const router = useRouter();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentKind, setDocumentKind] = useState<DocumentKind>("cv");
  const [dragging, setDragging] = useState(false);
  const docStream = useEventStream();
  const uploading = docStream.isStreaming;
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraftText, setEditDraftText] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<UploadedDocumentDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showConfirmed, setShowConfirmed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null);
    setSelectedFile(e.target.files?.[0] ?? null);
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
          router.refresh();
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
      router.refresh();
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
        evidences.map((item) => (item.id === ev.id ? data.evidence : item))
      );
      setEditingId(null);
      setEditDraftText("");
      if (action !== "reject") {
        onProfileUpdated(data.profile);
        onNotify(`Confirmed: ${data.evidence.displayLabel}`);
      } else {
        onNotify(`Rejected: ${ev.displayLabel}`);
      }
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not save your review decision."
      );
    } finally {
      setReviewingId(null);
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
        <form onSubmit={uploadSelectedFile} className="space-y-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`rounded-[8px] border border-dashed p-5 text-center space-y-2 transition-colors ${
              dragging
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--border-strong)] bg-[var(--surface-muted)]"
            }`}
          >
            <p className="text-sm font-medium text-[var(--ink)]">
              {selectedFile
                ? `${selectedFile.name} (${Math.round(selectedFile.size / 1024)} KB)`
                : "Drop your PDF or DOCX here, or choose a file"}
            </p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Supported: .pdf, .docx · Max 10 MB
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <label className="min-h-[44px] sm:min-h-[34px] inline-flex cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]">
                Choose file
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleFileInput}
                  className="sr-only"
                />
              </label>
              <select
                aria-label="Document type"
                value={documentKind}
                onChange={(e) => setDocumentKind(e.target.value as DocumentKind)}
                className={`${UI_SELECT_CLASS} w-auto`}
              >
                <option value="cv">CV / Resume</option>
                <option value="transcript">Transcript</option>
                <option value="certificate">Certificate</option>
                <option value="other">Other</option>
              </select>
              <Button
                type="submit"
                variant="primary"
                className="min-h-[44px] sm:min-h-[34px]"
                disabled={uploading || !selectedFile}
              >
                {uploading ? "Extracting live..." : "Extract suggestions"}
              </Button>
              {uploading ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-[44px] sm:min-h-[34px]"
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
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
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

      <Section
        title={`Suggestions awaiting review (${pending.length})`}
        helperText="Source: Self-reported · Extracted · Confirmed · Verified"
      >
        {pending.length === 0 ? (
          <EmptyState
            title="Review queue clear"
            description="Upload a CV or certificate above whenever you want AI to extract structured evidence."
          />
        ) : (
          <div className="space-y-3">
            {pending.map((ev) => {
              const sourceDisplay = verificationStatusDisplay(ev.status);
              const isEditing = editingId === ev.id;
              const canEditInline = getEditableTextFromValue(ev.category, ev.value) !== "";

              return (
                <div
                  key={ev.id}
                  className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5 text-xs min-w-0 break-words"
                >
                  {ev.conflict?.hasConflict ? (
                    <InlineStatus
                      variant="warning"
                      title="Profile value differs"
                      message={`Current "${ev.conflict.currentValue}" vs document "${ev.conflict.suggestedValue}".`}
                    />
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                        {CATEGORY_LABELS[ev.category] ?? ev.category}
                        {ev.pageNumber ? ` · Page ${ev.pageNumber}` : ""}
                      </span>
                      <p className="text-sm font-semibold text-[var(--ink)]">
                        {ev.displayLabel}
                      </p>
                    </div>
                    <StatusPill token={sourceDisplay.token} label={sourceDisplay.label} />
                  </div>

                  {ev.evidenceSnippet ? (
                    <blockquote className="rounded-[6px] border-l-2 border-[var(--border-strong)] bg-[var(--surface-muted)] px-3 py-2 italic text-[var(--ink-secondary)]">
                      &ldquo;{ev.evidenceSnippet}&rdquo;
                    </blockquote>
                  ) : null}

                  {isEditing ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <FormField label="Edit value" htmlFor={`edit-${ev.id}`}>
                        <input
                          id={`edit-${ev.id}`}
                          value={editDraftText}
                          onChange={(e) => setEditDraftText(e.target.value)}
                          className={UI_INPUT_CLASS}
                        />
                      </FormField>
                      <div className="flex items-end gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={reviewingId === ev.id}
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
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="min-h-[44px] sm:min-h-[32px]"
                        disabled={reviewingId === ev.id}
                        onClick={() => void handleReview(ev, "confirm")}
                      >
                        Confirm
                      </Button>
                      {canEditInline ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="min-h-[44px] sm:min-h-[32px]"
                          onClick={() => {
                            setEditingId(ev.id);
                            setEditDraftText(getEditableTextFromValue(ev.category, ev.value));
                          }}
                        >
                          Edit
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="min-h-[44px] sm:min-h-[32px]"
                        disabled={reviewingId === ev.id}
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
        )}
      </Section>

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
