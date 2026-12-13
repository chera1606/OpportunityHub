"use client";

import { useMemo, useState } from "react";
import { ApplicationTimeline } from "@/components/replies/application-timeline";
import type {
  EmployerReply,
  ProposedAction,
  ProposedActionKind,
  SavedApplicationOption,
} from "@/lib/replies/types";
import { CATEGORY_LABEL } from "@/lib/replies/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { UI_SELECT_CLASS, UI_TEXTAREA_CLASS } from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";
import { StatusPill } from "@/components/ui/status-pill";

function formatReceived(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ActionCard({
  action,
  checked,
  onToggle,
  draftBody,
  onDraftChange,
}: {
  action: ProposedAction;
  checked: boolean;
  onToggle: () => void;
  draftBody?: string;
  onDraftChange?: (value: string) => void;
}) {
  const locked = action.kind === "scam_warning";
  return (
    <div
      className={`rounded-[12px] border p-4 space-y-3 ${
        action.kind === "scam_warning"
          ? "border-[var(--status-missing-border)] bg-[var(--status-missing-bg)]"
          : action.kind === "gentle_message"
            ? "border-[var(--status-confirm-border)] bg-[var(--status-confirm-bg)]"
            : "border-[var(--border)] bg-[var(--surface)]"
      }`}
    >
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 accent-[var(--accent)]"
          checked={locked ? true : checked}
          disabled={locked}
          onChange={onToggle}
        />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-[var(--ink)]">
            {action.title}
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--ink-secondary)]">
            {action.detail}
          </span>
          {action.eventAt ? (
            <span className="mt-1 block font-mono text-[11px] text-[var(--ink)]">
              When: {action.eventAt.replace("T", " ")}
            </span>
          ) : null}
          {action.outcomeStage ? (
            <span className="mt-1 block text-[11px] text-[var(--ink-secondary)]">
              Proposed status: {action.outcomeStage}
            </span>
          ) : null}
        </span>
      </label>
      {action.draftBody && checked ? (
        <textarea
          aria-label="Editable draft"
          rows={7}
          value={draftBody ?? action.draftBody}
          onChange={(e) => onDraftChange?.(e.target.value)}
          className={UI_TEXTAREA_CLASS}
        />
      ) : null}
    </div>
  );
}

export function ReplyDetail({
  reply,
  application,
  applications,
  relatedReplies,
  onMatch,
  onApprove,
  onDismiss,
}: {
  reply: EmployerReply;
  application: SavedApplicationOption | null;
  applications: SavedApplicationOption[];
  relatedReplies: EmployerReply[];
  onMatch: (applicationId: string | null) => void;
  onApprove: (kinds: ProposedActionKind[], draftByKind: Partial<Record<ProposedActionKind, string>>) => void;
  onDismiss: () => void;
}) {
  const selectable = reply.proposedActions.filter((a) => a.kind !== "scam_warning");
  const [selected, setSelected] = useState<ProposedActionKind[]>(() =>
    selectable.filter((a) => a.kind !== "draft_reply" || reply.category !== "rejection").map((a) => a.kind)
  );
  const [drafts, setDrafts] = useState<Partial<Record<ProposedActionKind, string>>>(() => {
    const next: Partial<Record<ProposedActionKind, string>> = {};
    for (const action of reply.proposedActions) {
      if (action.draftBody) next[action.kind] = action.draftBody;
    }
    return next;
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const approved = reply.reviewStatus === "approved";
  const highRisk = reply.scamRisk === "high";

  const selectedDraft = useMemo(() => {
    const kind = selected.find(
      (k) => k === "draft_reply" || k === "follow_up_draft"
    );
    return kind ? drafts[kind] : undefined;
  }, [drafts, selected]);

  async function copyDraft() {
    const text = selectedDraft;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function toggle(kind: ProposedActionKind) {
    setSelected((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind]
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill
              token={
                highRisk
                  ? "MISSING"
                  : reply.category === "offer"
                    ? "MATCHED"
                    : "NEEDS_CONFIRMATION"
              }
              label={CATEGORY_LABEL[reply.category]}
            />
            <Badge tone="dashed">{reply.source === "paste" ? "Pasted" : "Forwarded"}</Badge>
            {reply.reviewStatus === "approved" ? (
              <Badge tone="accent">Approved by you</Badge>
            ) : null}
          </div>
          <h2 className="text-lg font-semibold text-[var(--ink)] text-balance">
            {reply.subject}
          </h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            {reply.senderName}
            {reply.senderEmail ? ` · ${reply.senderEmail}` : ""} ·{" "}
            {formatReceived(reply.receivedAt)}
          </p>
        </div>
      </div>

      {highRisk ? (
        <InlineStatus
          variant="error"
          title="Scam warning — do not pay a fee"
          message={
            reply.scamWarnings.join(" ") ||
            "Legitimate employers do not charge you to interview or start work."
          }
        />
      ) : (
        <InlineStatus
          variant="info"
          title="Nothing leaves this screen unless you copy it"
          message="Approving a draft copies it for you to send from your own email. Approving a status change only updates the hub."
        />
      )}

      <Card>
        <CardSection className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--ink)]">Matched application</h3>
          <select
            aria-label="Matched application"
            value={reply.matchedApplicationId ?? ""}
            onChange={(e) => onMatch(e.target.value || null)}
            className={UI_SELECT_CLASS}
          >
            <option value="">Unmatched — pick a job</option>
            {applications.map((app) => (
              <option key={app.id} value={app.id}>
                {app.organization} — {app.title}
                {app.demo ? " (sample)" : ""}
              </option>
            ))}
          </select>
          {reply.matchNeedsConfirm && reply.matchedApplicationId ? (
            <p className="text-xs text-[var(--status-confirm-fg)]">
              Low confidence match. Confirm this is the right job.
            </p>
          ) : null}
          {application ? (
            <ApplicationTimeline
              application={application}
              replies={relatedReplies}
            />
          ) : (
            <p className="text-xs text-[var(--ink-secondary)]">
              Unmatched mail sits in Needs you until you attach it to a pipeline job.
            </p>
          )}
        </CardSection>
      </Card>

      <Card>
        <CardSection className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--ink)]">What they wrote</h3>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-secondary)]">
            {reply.body}
          </p>
        </CardSection>
      </Card>

      {reply.gentleMessage && reply.category === "rejection" ? (
        <InlineStatus variant="warning" title="For you" message={reply.gentleMessage} />
      ) : null}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-[var(--ink)]">Proposed actions</h3>
        <p className="text-xs text-[var(--ink-secondary)]">
          {reply.summary}
        </p>
        <div className="space-y-3">
          {reply.proposedActions.map((action) => (
            <ActionCard
              key={action.kind}
              action={action}
              checked={
                action.kind === "scam_warning" || selected.includes(action.kind)
              }
              onToggle={() => toggle(action.kind)}
              draftBody={drafts[action.kind]}
              onDraftChange={(value) =>
                setDrafts((prev) => ({ ...prev, [action.kind]: value }))
              }
            />
          ))}
        </div>
      </div>

      {approved ? (
        <InlineStatus
          variant="success"
          title="You already approved this"
          message="You can still copy a draft. Status and reminders stay as you left them."
        />
      ) : null}

      <div className="flex flex-wrap gap-2">
        {selectedDraft ? (
          <Button variant="secondary" onClick={() => void copyDraft()}>
            {copied ? "Draft copied" : "Copy draft to send yourself"}
          </Button>
        ) : null}
        <Button
          variant="primary"
          disabled={approved || (selected.length === 0 && !highRisk)}
          onClick={() => setConfirmOpen(true)}
        >
          Approve selected
        </Button>
        <Button variant="ghost" disabled={approved} onClick={onDismiss}>
          Dismiss
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Approve these actions?"
        description={
          highRisk
            ? "We will keep the scam warning on this thread. No email will be sent, and no payment flow exists in the hub."
            : "We will apply only what you selected, inside the hub. No email is sent. Copy the draft if you want to reply from your own inbox."
        }
        confirmLabel="Approve"
        cancelLabel="Not yet"
        destructive={false}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          const kinds = highRisk
            ? Array.from(new Set(["scam_warning" as const, ...selected]))
            : selected;
          onApprove(kinds, drafts);
          setConfirmOpen(false);
        }}
      />
    </div>
  );
}
