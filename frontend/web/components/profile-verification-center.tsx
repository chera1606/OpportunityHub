"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type {
  ProfileEvidenceDto,
  UploadedDocumentDto,
} from "@/lib/services/document-service";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import type { DocumentKind, VerificationStatus } from "@/lib/types/ai";

const CATEGORY_ORDER: Array<{ key: string; title: string; subtitle?: string }> = [
  { key: "graduation_year", title: "Graduation Year" },
  { key: "education_level", title: "Education Level" },
  { key: "education", title: "Education History" },
  { key: "target_role", title: "Target Role" },
  { key: "location", title: "Location" },
  { key: "skill", title: "Skills & Tools" },
  {
    key: "experience",
    title: "Work Experience & Internships",
    subtitle: "Formal employment, internships, research, and freelance roles contribute to calculated experience duration.",
  },
  {
    key: "project",
    title: "Projects",
    subtitle: "Demonstrates applied skills for Fit & Application Prep without counting as formal employment years.",
  },
  { key: "language", title: "Languages & Proficiency" },
  { key: "certification", title: "Certifications" },
  { key: "achievement", title: "Achievements & Awards" },
];

const STATUS_BADGE: Record<
  VerificationStatus,
  { label: string; className: string }
> = {
  verified: {
    label: "Independently Verified",
    className: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  user_confirmed: {
    label: "Student-Confirmed",
    className: "bg-sky-50 text-sky-800 border border-sky-200",
  },
  document_extracted: {
    label: "Extracted — Needs Review",
    className: "bg-amber-50 text-amber-800 border border-amber-200",
  },
  user_provided: {
    label: "Self-Reported",
    className: "bg-indigo-50 text-indigo-700 border border-indigo-200",
  },
  unverified: {
    label: "Unverified",
    className: "bg-slate-100 text-slate-600 border border-slate-200",
  },
  rejected: {
    label: "Rejected",
    className: "bg-rose-50 text-rose-700 border border-rose-200",
  },
};

function getEditableTextFromValue(category: string, val: unknown): string {
  if (!val || typeof val !== "object") {
    return typeof val === "string" || typeof val === "number" ? String(val) : "";
  }
  const obj = val as Record<string, unknown>;
  if (category === "graduation_year" && obj.graduationYear !== undefined) {
    return String(obj.graduationYear);
  }
  if (category === "education_level" && obj.educationLevel !== undefined) {
    return String(obj.educationLevel);
  }
  if (category === "target_role" && obj.targetRole !== undefined) {
    return String(obj.targetRole);
  }
  if (category === "location" && obj.location !== undefined) {
    return String(obj.location);
  }
  if ((category === "skill" || category === "certification") && obj.name !== undefined) {
    return String(obj.name);
  }
  if (category === "achievement" && obj.description !== undefined) {
    return String(obj.description);
  }
  if (category === "language" && obj.language !== undefined) {
    return String(obj.language);
  }
  return "";
}

function buildEditedPayload(
  category: string,
  originalVal: unknown,
  draftText: string
): { editedValue: unknown; editedLabel?: string } {
  const trimmed = draftText.trim();
  const base =
    originalVal && typeof originalVal === "object"
      ? { ...(originalVal as Record<string, unknown>) }
      : {};

  switch (category) {
    case "graduation_year":
      return {
        editedValue: { graduationYear: Number.parseInt(trimmed, 10) },
        editedLabel: `Graduation Year: ${trimmed}`,
      };
    case "education_level":
      return {
        editedValue: { educationLevel: trimmed },
        editedLabel: `Education Level: ${trimmed}`,
      };
    case "target_role":
      return {
        editedValue: { targetRole: trimmed },
        editedLabel: `Target Role: ${trimmed}`,
      };
    case "location":
      return {
        editedValue: { location: trimmed },
        editedLabel: `Location: ${trimmed}`,
      };
    case "skill":
    case "certification":
      return {
        editedValue: { name: trimmed },
        editedLabel: trimmed,
      };
    case "achievement":
      return {
        editedValue: { description: trimmed },
        editedLabel: trimmed,
      };
    case "language":
      return {
        editedValue: { ...base, language: trimmed },
        editedLabel: base.proficiency
          ? `${trimmed} (${String(base.proficiency)})`
          : trimmed,
      };
    default:
      return { editedValue: originalVal };
  }
}

export function ProfileVerificationCenter({
  initialDocuments,
  initialEvidences,
  onProfileUpdated,
}: {
  initialDocuments: UploadedDocumentDto[];
  initialEvidences: ProfileEvidenceDto[];
  onProfileUpdated?: (profile: CandidateProfileDto) => void;
}) {
  const router = useRouter();
  const [documents, setDocuments] =
    useState<UploadedDocumentDto[]>(initialDocuments);
  const [evidences, setEvidences] =
    useState<ProfileEvidenceDto[]>(initialEvidences);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentKind, setDocumentKind] = useState<DocumentKind>("cv");
  const [uploading, setUploading] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraftText, setEditDraftText] = useState("");
  const [showRejected, setShowRejected] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setError(null);
    setStatusMessage(null);
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
  }

  async function handleUploadSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile) {
      setError("Choose a PDF or DOCX file first.");
      return;
    }

    setError(null);
    setStatusMessage(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("documentKind", documentKind);

      const response = await fetch("/api/profile/documents", {
        method: "POST",
        body: formData,
      });
      const body = (await response.json()) as {
        document?: UploadedDocumentDto;
        evidences?: ProfileEvidenceDto[];
        deduplicated?: boolean;
        error?: string;
        rule?: string;
      };

      if (!response.ok || !body.document) {
        throw new Error(
          body.error || "Failed to upload and extract document."
        );
      }

      const uploadedDoc = body.document;
      const newEvs = body.evidences ?? [];

      setDocuments((prev) => {
        const filtered = prev.filter((d) => d.id !== uploadedDoc.id);
        return [uploadedDoc, ...filtered];
      });
      setEvidences((prev) => {
        const existingIds = new Set(newEvs.map((e) => e.id));
        return [...newEvs, ...prev.filter((e) => !existingIds.has(e.id))];
      });
      setSelectedFile(null);
      setStatusMessage(
        body.deduplicated
          ? `Matched previously processed document '${uploadedDoc.fileName}'. Review individual extracted items below.`
          : `Extracted ${newEvs.length} profile suggestion(s) from '${uploadedDoc.fileName}'. Confirm or reject each item individually below.`
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process document."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteDocument(documentId: string) {
    setError(null);
    setStatusMessage(null);
    setDeletingDocId(documentId);
    try {
      await apiFetch<{ deleted: boolean }>(
        `/api/profile/documents/${encodeURIComponent(documentId)}`,
        { method: "DELETE" }
      );
      setDocuments((prev) => prev.filter((d) => d.id !== documentId));
      setEvidences((prev) =>
        prev.filter(
          (ev) =>
            !(ev.documentId === documentId && ev.status === "document_extracted")
        )
      );
      setStatusMessage(
        "Document removed from private storage along with unreviewed extracted suggestions."
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Failed to delete document."
      );
    } finally {
      setDeletingDocId(null);
    }
  }

  async function handleReviewEvidence(
    ev: ProfileEvidenceDto,
    action: "confirm" | "edit_and_confirm" | "reject"
  ) {
    setError(null);
    setStatusMessage(null);
    setReviewingId(ev.id);

    try {
      const payload =
        action === "edit_and_confirm"
          ? {
              action,
              ...buildEditedPayload(ev.category, ev.value, editDraftText),
            }
          : { action };

      const data = await apiFetch<{
        evidence: ProfileEvidenceDto;
        profile: CandidateProfileDto;
      }>(`/api/profile/evidence/${encodeURIComponent(ev.id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });

      setEvidences((prev) =>
        prev.map((item) => (item.id === ev.id ? data.evidence : item))
      );
      setEditingId(null);
      setEditDraftText("");
      if (action !== "reject") {
        onProfileUpdated?.(data.profile);
        setStatusMessage(
          `Confirmed '${data.evidence.displayLabel}' (marked as Student-Confirmed — never auto-marked Verified).`
        );
      } else {
        setStatusMessage(`Rejected suggestion '${ev.displayLabel}'.`);
      }
      router.refresh();
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Could not save review decision."
      );
    } finally {
      setReviewingId(null);
    }
  }

  const pendingCount = evidences.filter(
    (e) => e.status === "document_extracted"
  ).length;
  const conflictCount = evidences.filter(
    (e) => e.status === "document_extracted" && e.conflict?.hasConflict
  ).length;
  const confirmedCount = evidences.filter(
    (e) => e.status === "user_confirmed" || e.status === "verified"
  ).length;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Profile Verification Center
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Upload your CV, transcript, or certificates (PDF/DOCX, max 10 MB). AI
            extracts suggestions with source quotes — review and confirm or
            reject each attribute individually.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 font-medium text-amber-800">
            {pendingCount} awaiting review
          </span>
          {conflictCount > 0 ? (
            <span className="rounded-full bg-rose-50 border border-rose-200 px-3 py-1 font-semibold text-rose-700">
              {conflictCount} conflict{conflictCount > 1 ? "s" : ""}
            </span>
          ) : null}
          <span className="rounded-full bg-sky-50 border border-sky-200 px-3 py-1 font-medium text-sky-800">
            {confirmedCount} confirmed
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 flex flex-wrap items-center gap-3">
        <span className="font-semibold text-slate-900">Evidence States:</span>
        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-indigo-700">
          Self-Reported
        </span>
        <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-amber-800">
          Extracted (Needs Review)
        </span>
        <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-sky-800">
          Student-Confirmed (not independently verified)
        </span>
        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-emerald-700">
          Independently Verified
        </span>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
        >
          {error}
        </div>
      ) : null}

      {statusMessage ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {statusMessage}
        </div>
      ) : null}

      <form
        onSubmit={handleUploadSubmit}
        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
      >
        <div className="grid gap-3 sm:grid-cols-4 items-end">
          <div className="sm:col-span-2">
            <label
              htmlFor="doc-upload-input"
              className="block text-xs font-medium text-slate-700"
            >
              Upload Supporting Document (PDF or DOCX)
            </label>
            <input
              id="doc-upload-input"
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFileChange}
              className="mt-1 block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="doc-kind-select"
              className="block text-xs font-medium text-slate-700"
            >
              Document Kind
            </label>
            <select
              id="doc-kind-select"
              value={documentKind}
              onChange={(e) => setDocumentKind(e.target.value as DocumentKind)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="cv">CV / Resume</option>
              <option value="transcript">Academic Transcript</option>
              <option value="certificate">Certificate / License</option>
              <option value="other">Other Supporting Document</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {uploading ? "Extracting Evidence..." : "Upload & Extract"}
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          Files are stored privately, checked for valid PDF/DOCX signatures, and
          never automatically overwrite confirmed or manual profile fields.
        </p>
      </form>

      {documents.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Uploaded Documents ({documents.length})
          </h3>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {doc.fileName}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-600">
                      {doc.documentKind}
                    </span>
                    <span className="text-slate-500">
                      {doc.pageCount} page{doc.pageCount > 1 ? "s" : ""} &middot;{" "}
                      {Math.max(1, Math.round(doc.byteSize / 1024))} KB
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        doc.extractionStatus === "completed"
                          ? "bg-emerald-50 text-emerald-700"
                          : doc.extractionStatus === "failed"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {doc.extractionStatus}
                    </span>
                  </div>
                  {doc.warnings.length > 0 ? (
                    <p className="mt-1 text-[11px] text-amber-800">
                      Warnings: {doc.warnings.slice(0, 2).join(" | ")}
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  disabled={deletingDocId === doc.id}
                  onClick={() => void handleDeleteDocument(doc.id)}
                  className="text-rose-600 hover:text-rose-800 font-medium"
                >
                  {deletingDocId === doc.id ? "Removing..." : "Delete"}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {evidences.length === 0 ? (
        <p className="text-xs text-slate-500">
          No document-extracted suggestions yet. Upload a PDF or DOCX CV above to
          populate attribute-level evidence suggestions.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Extracted Evidence &amp; Attribute Review
            </h3>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={showRejected}
                onChange={(e) => setShowRejected(e.target.checked)}
                className="rounded border-slate-300"
              />
              Show rejected suggestions
            </label>
          </div>

          {CATEGORY_ORDER.map((group) => {
            const items = evidences.filter(
              (ev) =>
                ev.category === group.key &&
                (showRejected || ev.status !== "rejected")
            );
            if (items.length === 0) {
              return null;
            }

            return (
              <div
                key={group.key}
                className="space-y-2 rounded-xl border border-slate-200 p-4"
              >
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    {group.title} ({items.length})
                  </h4>
                  {group.subtitle ? (
                    <p className="text-[11px] text-slate-500">
                      {group.subtitle}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2.5">
                  {items.map((ev) => {
                    const statusStyle =
                      STATUS_BADGE[ev.status] ?? STATUS_BADGE.unverified;
                    const editableText = getEditableTextFromValue(
                      ev.category,
                      ev.value
                    );
                    const canInlineEdit = Boolean(editableText);
                    const isEditing = editingId === ev.id;

                    return (
                      <div
                        key={ev.id}
                        className={`rounded-lg border p-3 text-xs space-y-2 ${
                          ev.conflict?.hasConflict
                            ? "border-rose-300 bg-rose-50/40"
                            : "border-slate-200 bg-slate-50/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {ev.displayLabel}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Source:{" "}
                              {ev.documentFileName ?? "Uploaded Document"}
                              {ev.pageNumber ? ` (Page ${ev.pageNumber})` : ""}
                              {ev.confidenceLabel
                                ? ` · Extraction certainty: ${ev.confidenceLabel}`
                                : ""}
                            </p>
                          </div>

                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusStyle.className}`}
                          >
                            {statusStyle.label}
                          </span>
                        </div>

                        {ev.evidenceSnippet ? (
                          <blockquote className="border-l-2 border-slate-300 pl-2.5 text-[11px] italic text-slate-700">
                            &ldquo;{ev.evidenceSnippet}&rdquo;
                          </blockquote>
                        ) : null}

                        {ev.conflict?.hasConflict ? (
                          <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-900">
                            <span className="font-semibold">
                              Profile Conflict:
                            </span>{" "}
                            {ev.conflict.reason} Confirming replaces the current
                            profile value ({ev.conflict.currentValue}) with{" "}
                            {ev.conflict.suggestedValue}.
                          </div>
                        ) : null}

                        {ev.confirmedAt ? (
                          <p className="text-[11px] text-sky-800">
                            Confirmed by student on{" "}
                            {ev.confirmedAt.slice(0, 10)} (not independently
                            verified)
                          </p>
                        ) : null}

                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={editDraftText}
                              onChange={(e) => setEditDraftText(e.target.value)}
                              className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                            />
                            <button
                              type="button"
                              disabled={reviewingId === ev.id}
                              onClick={() =>
                                void handleReviewEvidence(
                                  ev,
                                  "edit_and_confirm"
                                )
                              }
                              className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                            >
                              Save &amp; Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraftText("");
                              }}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {ev.status !== "user_confirmed" &&
                            ev.status !== "verified" ? (
                              <button
                                type="button"
                                disabled={reviewingId === ev.id}
                                onClick={() =>
                                  void handleReviewEvidence(ev, "confirm")
                                }
                                className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                {reviewingId === ev.id
                                  ? "Saving..."
                                  : ev.conflict?.hasConflict
                                    ? "Replace & Confirm"
                                    : "Confirm & Apply"}
                              </button>
                            ) : null}

                            {canInlineEdit && ev.status !== "verified" ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(ev.id);
                                  setEditDraftText(editableText);
                                }}
                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                Edit
                              </button>
                            ) : null}

                            {ev.status !== "rejected" &&
                            ev.status !== "verified" ? (
                              <button
                                type="button"
                                disabled={reviewingId === ev.id}
                                onClick={() =>
                                  void handleReviewEvidence(ev, "reject")
                                }
                                className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                              >
                                Reject
                              </button>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
