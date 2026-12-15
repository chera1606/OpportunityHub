"use client";

import Link from "next/link";
import { useState } from "react";
import { useEventStream } from "@/hooks/use-event-stream";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import { formatDateDisplay } from "@/lib/deadline-utils";
import type { ApplicationPrepPack } from "@/lib/types/ai";
import {
  CHANNEL_LABELS,
  resolvePipelineOutcomeToken,
  type SavedOpportunityItem,
} from "@/components/pipeline/pipeline-helpers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FormField,
  UI_INPUT_CLASS,
  UI_TEXTAREA_CLASS,
} from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";
import { LiveSteps } from "@/components/ui/live-steps";
import { StatusPill } from "@/components/ui/status-pill";

function MailIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      className="h-[18px] w-[18px]"
      aria-hidden="true"
    >
      <rect x="2" y="3.5" width="12" height="9" rx="1.5" />
      <path
        d="m2.5 4.5 5.5 4 5.5-4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PipelinePrepSteps({
  item,
  busy = false,
  onItemUpdated,
  onPatch,
  onNotify,
}: {
  item: SavedOpportunityItem;
  busy?: boolean;
  onItemUpdated: (updated: SavedOpportunityItem) => void;
  onPatch: (
    id: string,
    payload: Record<string, unknown>,
    fallbackMessage: string,
    toastMessage?: string
  ) => Promise<SavedOpportunityItem | null>;
  onNotify: (message: string, tone?: "neutral" | "error") => void;
}) {
  const [formText, setFormText] = useState("");
  const [mergeSteps, setMergeSteps] = useState(true);
  const [savingProfileInline, setSavingProfileInline] = useState(false);
  const prepStream = useEventStream();
  const preparing = prepStream.isStreaming || savingProfileInline;
  const [prepDraft, setPrepDraft] = useState<ApplicationPrepPack | null>(
    item.prepPack
  );
  const [missingGithub, setMissingGithub] = useState("");
  const [missingLinkedin, setMissingLinkedin] = useState("");
  const [missingCv, setMissingCv] = useState("");
  const [approvalChecked, setApprovalChecked] = useState(item.prepApproved);
  const [showCitationsInfo, setShowCitationsInfo] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const prep = prepDraft ?? item.prepPack;
  const isEmailDraft = Boolean(
    prep && (prep.detected_channel === "email" || prep.email_subject !== null)
  );
  const draftNoun = !prep
    ? "Written draft"
    : isEmailDraft
      ? "Email reply"
      : prep.draft_kind === "cover_letter"
        ? "Cover letter"
        : prep.draft_kind === "form_answers"
          ? "Form answers"
          : prep.draft_kind === "essay_outline"
            ? "Essay outline"
            : "Written draft";
  const outcome = resolvePipelineOutcomeToken(item);
  const missingInputs = prep?.missing_student_inputs ?? [];
  const hasProfileMissing = missingInputs.some(
    (m) =>
      m.key === "github_url" ||
      m.key === "linkedin_url" ||
      m.key === "cv_summary"
  );

  async function runPrepare() {
    await prepStream.start({
      url: `/api/opportunities/saved/${encodeURIComponent(item.id)}/prepare/stream`,
      body: {
        formText: formText.trim() || null,
        appendChecklistSteps: mergeSteps,
      },
      onDone: async () => {
        try {
          const refreshed = await apiFetch<{ item: SavedOpportunityItem }>(
            `/api/opportunities/saved/${encodeURIComponent(item.id)}`,
            { method: "GET" }
          );
          onItemUpdated(refreshed.item);
          setPrepDraft(refreshed.item.prepPack);
          setApprovalChecked(refreshed.item.prepApproved);
          onNotify(
            "Application drafts prepared. Review every line before approving."
          );
        } catch (err) {
          onNotify(
            err instanceof BrowserApiError
              ? err.message
              : "Prepared drafts, but could not reload saved item.",
            "error"
          );
        }
      },
    });
  }

  async function saveMissingAndRegenerate() {
    const patch: Record<string, string> = {};
    if (missingGithub.trim()) patch.githubUrl = missingGithub.trim();
    if (missingLinkedin.trim()) patch.linkedinUrl = missingLinkedin.trim();
    if (missingCv.trim()) patch.cvText = missingCv.trim();
    if (Object.keys(patch).length === 0) {
      onNotify("Enter at least one detail before updating.", "error");
      return;
    }
    setSavingProfileInline(true);
    try {
      await apiFetch("/api/profile", {
        method: "PUT",
        body: JSON.stringify(patch),
      });
      setMissingGithub("");
      setMissingLinkedin("");
      setMissingCv("");
      setSavingProfileInline(false);
      await runPrepare();
    } catch (err) {
      onNotify(
        err instanceof BrowserApiError
          ? err.message
          : "Could not save profile details.",
        "error"
      );
      setSavingProfileInline(false);
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      onNotify("Copy failed in this browser. Select the text manually.", "error");
    }
  }

  async function saveEdits(approve?: boolean, markSubmitted?: boolean) {
    if (!prep) return;
    const nextApprove = approve ?? approvalChecked;
    const nextStatus = markSubmitted
      ? "Submitted"
      : nextApprove && item.status === "Discovered"
        ? "Ready"
        : undefined;
    const updated = await onPatch(
      item.id,
      {
        prepPack: prep,
        prepApproved: nextApprove,
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(markSubmitted && item.outcomeStage === "Pending"
          ? { outcomeStage: "Applied" }
          : {}),
      },
      "Could not save draft changes.",
      markSubmitted
        ? "Marked as submitted."
        : nextApprove
          ? "Draft approved and saved."
          : "Draft edits saved."
    );
    if (updated) {
      setPrepDraft(updated.prepPack);
      setApprovalChecked(updated.prepApproved);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--ink)]">
            Step 1 · Eligibility & channel check
          </span>
          <StatusPill token={outcome.token} label={outcome.label} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <span>
            Channel:{" "}
            <strong className="font-medium text-[var(--ink)]">
              {CHANNEL_LABELS[
                (prep?.detected_channel ??
                  item.submissionChannel) as keyof typeof CHANNEL_LABELS
              ] ?? "Unspecified"}
            </strong>
          </span>
          {prep?.submission_target ? (
            <span className="truncate">Target: {prep.submission_target}</span>
          ) : null}
          {outcome.token !== "MATCHED" ? (
            <Link
              href={`/profile?returnTo=${encodeURIComponent(`/pipeline?open=${item.id}`)}`}
              className="font-medium text-[var(--accent)] underline underline-offset-2"
            >
              Fix on profile →
            </Link>
          ) : null}
        </div>
      </div>

      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[var(--ink)]">
              {prep ? "Regenerate tailored drafts" : "Prepare tailored application"}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              Drafts use your confirmed profile, GitHub/LinkedIn links, and CV evidence.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={prep ? "secondary" : "primary"}
              size="md"
              disabled={busy || preparing}
              onClick={() => void runPrepare()}
            >
              {preparing
                ? "Preparing live..."
                : prep
                  ? "Regenerate"
                  : "Prepare application"}
            </Button>
            {prepStream.isStreaming ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => prepStream.stop()}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </div>

        {prepStream.status === "error" && prepStream.error ? (
          <InlineStatus
            variant="error"
            message={prepStream.error.message}
            actionLabel="Retry"
            onAction={() => void runPrepare()}
          />
        ) : null}

        {prepStream.status !== "idle" &&
        (prepStream.isStreaming || prepStream.steps.length > 0) ? (
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
            <LiveSteps
              steps={
                prepStream.steps.length > 0
                  ? prepStream.steps
                  : [
                      {
                        id: "preflight",
                        label: "Checking eligibility & application channel...",
                        status: "running",
                      },
                    ]
              }
              variant="timeline"
            />
          </div>
        ) : null}

        <FormField
          label="Optional: paste application form link, questions, or email"
          htmlFor={`form-q-${item.id}`}
          helperText="Paste a form URL (we'll extract its prompts) or paste questions / email instructions directly."
        >
          <textarea
            id={`form-q-${item.id}`}
            rows={2}
            value={formText}
            onChange={(e) => setFormText(e.target.value)}
            placeholder="Paste application form link (https://...), questions, or email instructions..."
            className={UI_TEXTAREA_CLASS}
          />
        </FormField>
        <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <input
            type="checkbox"
            checked={mergeSteps}
            onChange={(e) => setMergeSteps(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          Add suggested submission steps to my checklist
        </label>
      </div>

      {prep ? (
        <>
          {missingInputs.length > 0 ? (
            <div className="rounded-[8px] border border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)] p-3.5 space-y-2.5 text-xs">
              <p className="font-semibold text-[var(--status-confirm-fg)]">
                Step 2 · Details needed from you
              </p>
              <ul className="list-disc pl-4 space-y-1 text-[var(--ink)]">
                {missingInputs.map((m) => (
                  <li key={`${m.key}-${m.label}`}>
                    <strong>{m.label}:</strong> {m.why_needed}
                  </li>
                ))}
              </ul>
              {hasProfileMissing ? (
                <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
                  {missingInputs.some((m) => m.key === "github_url") ? (
                    <input
                      type="url"
                      value={missingGithub}
                      onChange={(e) => setMissingGithub(e.target.value)}
                      placeholder="https://github.com/..."
                      aria-label="GitHub URL"
                      className={UI_INPUT_CLASS}
                    />
                  ) : null}
                  {missingInputs.some((m) => m.key === "linkedin_url") ? (
                    <input
                      type="url"
                      value={missingLinkedin}
                      onChange={(e) => setMissingLinkedin(e.target.value)}
                      placeholder="https://linkedin.com/in/..."
                      aria-label="LinkedIn URL"
                      className={UI_INPUT_CLASS}
                    />
                  ) : null}
                  {missingInputs.some((m) => m.key === "cv_summary") ? (
                    <textarea
                      rows={2}
                      value={missingCv}
                      onChange={(e) => setMissingCv(e.target.value)}
                      placeholder="Paste key CV project bullets..."
                      aria-label="CV highlights"
                      className={UI_TEXTAREA_CLASS}
                    />
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={preparing}
                    onClick={() => void saveMissingAndRegenerate()}
                  >
                    {preparing ? "Updating..." : "Save to profile & update draft"}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {prep.evidence_citations && prep.evidence_citations.length > 0 ? (
            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[var(--ink-secondary)]">
                  Grounded profile sources
                </span>
                <button
                  type="button"
                  onClick={() => setShowCitationsInfo((v) => !v)}
                  className="text-xs font-medium text-[var(--accent)] underline underline-offset-2"
                >
                  {showCitationsInfo ? "Hide note" : "How citations work"}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {prep.evidence_citations.map((c) => (
                  <Badge key={c} tone="neutral">
                    {c}
                  </Badge>
                ))}
              </div>
              {showCitationsInfo ? (
                <p className="text-[var(--ink-muted)] pt-1">
                  These labels refer to verified fields in your profile, CV text, and
                  linked evidence records used when writing this draft.
                </p>
              ) : null}
            </div>
          ) : null}

          {prep.missing_info_warnings.length > 0 ? (
            <InlineStatus
              variant="warning"
              title="Check before approving"
              message={prep.missing_info_warnings.join(" · ")}
            />
          ) : null}

          <div className="overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--ink-secondary)]"
                >
                  <MailIcon />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--ink)]">
                    Step 3 · Review &amp; edit draft
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    {draftNoun} · Edit freely — nothing sends automatically
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isEmailDraft ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!prep.email_subject}
                      onClick={() =>
                        void copyText("subject", prep.email_subject ?? "")
                      }
                    >
                      {copiedKey === "subject" ? "Copied" : "Copy subject"}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void copyText("body", prep.draft_text)}
                    >
                      {copiedKey === "body" ? "Copied" : "Copy message"}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void copyText("draft", prep.draft_text)}
                  >
                    {copiedKey === "draft" ? "Copied" : "Copy draft"}
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-4 p-4">
              {isEmailDraft ? (
                <FormField
                  label="Subject"
                  htmlFor={`subj-${item.id}`}
                  helperText="Becomes the subject line when you paste this into your email client."
                >
                  <input
                    id={`subj-${item.id}`}
                    type="text"
                    value={prep.email_subject ?? ""}
                    onChange={(e) =>
                      setPrepDraft({ ...prep, email_subject: e.target.value })
                    }
                    className={`${UI_INPUT_CLASS} font-medium`}
                  />
                </FormField>
              ) : null}

              <FormField
                label={isEmailDraft ? "Message" : draftNoun}
                htmlFor={`body-${item.id}`}
                helperText={
                  isEmailDraft
                    ? "Plain-text body. Check tone, links, and details before sending."
                    : undefined
                }
              >
                <textarea
                  id={`body-${item.id}`}
                  rows={isEmailDraft ? 9 : 7}
                  value={prep.draft_text}
                  onChange={(e) =>
                    setPrepDraft({ ...prep, draft_text: e.target.value })
                  }
                  className={UI_TEXTAREA_CLASS}
                />
              </FormField>
            </div>
          </div>

          {prep.form_qa.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--ink)]">
                  Form questions ({prep.form_qa.length})
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void copyText(
                      "all-qa",
                      prep.form_qa
                        .map((q, i) => `Q${i + 1}: ${q.question}\n${q.suggested_answer}`)
                        .join("\n\n")
                    )
                  }
                >
                  {copiedKey === "all-qa" ? "Copied all" : "Copy all"}
                </Button>
              </div>
              {prep.form_qa.map((qa, idx) => (
                <div
                  key={`${qa.question}-${idx}`}
                  className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[var(--ink)]">
                      {idx + 1}. {qa.question}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void copyText(`qa-${idx}`, qa.suggested_answer)}
                    >
                      {copiedKey === `qa-${idx}` ? "Copied" : "Copy"}
                    </Button>
                  </div>
                  {qa.human_instruction ? (
                    <p className="text-xs text-[var(--ink-muted)]">
                      Note: {qa.human_instruction}
                    </p>
                  ) : null}
                  <textarea
                    rows={2}
                    value={qa.suggested_answer}
                    aria-label={qa.question}
                    onChange={(e) => {
                      const nextQa = prep.form_qa.map((q, qIdx) =>
                        qIdx === idx ? { ...q, suggested_answer: e.target.value } : q
                      );
                      setPrepDraft({ ...prep, form_qa: nextQa });
                    }}
                    className={UI_TEXTAREA_CLASS}
                  />
                </div>
              ))}
            </div>
          ) : null}

          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-3">
            <p className="text-xs font-semibold text-[var(--ink)]">
              Step 4 · Approve & submit yourself
            </p>
            <label className="flex items-start gap-2.5 text-xs text-[var(--ink)]">
              <input
                type="checkbox"
                checked={approvalChecked}
                onChange={(e) => setApprovalChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                I reviewed my links, details, and draft wording, and I take
                responsibility for what I submit.
                {item.prepApprovedAt
                  ? ` (Approved ${formatDateDisplay(item.prepApprovedAt)})`
                  : ""}
              </span>
            </label>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="secondary"
                size="md"
                disabled={busy}
                onClick={() => void saveEdits(approvalChecked, false)}
              >
                Save draft & approval
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={busy || !approvalChecked}
                onClick={() => void saveEdits(true, true)}
              >
                Mark submitted
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
