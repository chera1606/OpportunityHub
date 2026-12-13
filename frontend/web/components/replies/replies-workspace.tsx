"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/api-browser";
import { mapEmailReplyDtoToUi } from "@/lib/replies/api-adapter";
import { classifyEmployerEmail, buildFollowUpDraft } from "@/lib/replies/classify";
import type { ClassifyResult } from "@/lib/replies/classify";
import type { EmailReplyDto } from "@/lib/services/email-reply-service";
import {
  DEMO_APPLICATIONS,
} from "@/lib/replies/demo-data";
import {
  addReply,
  applyApprovedActions,
  completeSetup,
  emptyState,
  markReplySeen,
  needsYouCount,
  newReplyId,
  quietApplications,
  readRepliesState,
  repliesForApplication,
  subscribeReplies,
  updateReply,
  writeRepliesState,
} from "@/lib/replies/store";
import type { EmployerReply, ProposedActionKind, RepliesSetupState, SavedApplicationOption } from "@/lib/replies/types";
import { CATEGORY_LABEL, QUIET_DAYS_THRESHOLD } from "@/lib/replies/types";
import { ApplicationTimeline } from "@/components/replies/application-timeline";
import { PasteEmailDrawer } from "@/components/replies/paste-email-drawer";
import { RepliesSetup } from "@/components/replies/replies-setup";
import { ReplyDetail } from "@/components/replies/reply-detail";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineStatus } from "@/components/ui/inline-status";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill } from "@/components/ui/status-pill";
import { Tabs } from "@/components/ui/tabs";
import { Toast } from "@/components/ui/toast";

type InboxTab = "needs_you" | "all" | "quiet" | "watch";

const EMPTY_REPLIES_SNAPSHOT = emptyState();

function formatRelative(iso: string, nowMs: number): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const days = Math.floor((nowMs - then) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

export function RepliesWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const snapshot = useSyncExternalStore(
    subscribeReplies,
    readRepliesState,
    () => EMPTY_REPLIES_SNAPSHOT
  );
  const [savedApps, setSavedApps] = useState<SavedApplicationOption[]>([]);
  const [serverReplies, setServerReplies] = useState<EmployerReply[]>([]);
  const [forwardingAddress, setForwardingAddress] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedFollowUp, setCopiedFollowUp] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const view = searchParams.get("view");
  const showSetup = !snapshot.setup.completed || view === "setup";
  const tabParam = searchParams.get("tab");
  const tab: InboxTab =
    tabParam === "all" || tabParam === "quiet" || tabParam === "watch"
      ? tabParam
      : "needs_you";
  const selectedId = searchParams.get("id");

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      apiFetch<{ items: Array<{
        id: string;
        title: string;
        organization: string;
        outcomeStage: string;
        submittedAt: string | null;
        createdAt: string;
      }> }>("/api/opportunities/saved"),
      apiFetch<{ replies: EmailReplyDto[] }>("/api/email/replies"),
      apiFetch<{ forwardingAddress: string }>("/api/email/forwarding"),
    ]).then(([appsRes, repliesRes, fwdRes]) => {
      if (cancelled) return;
      if (appsRes.status === "fulfilled") {
        setSavedApps(
          (appsRes.value.items ?? []).map((item) => ({
            id: item.id,
            title: item.title,
            organization: item.organization,
            outcomeStage: item.outcomeStage,
            appliedAt: item.submittedAt ?? item.createdAt,
            demo: false,
          }))
        );
      }
      if (repliesRes.status === "fulfilled") {
        setServerReplies((repliesRes.value.replies ?? []).map(mapEmailReplyDtoToUi));
      }
      if (fwdRes.status === "fulfilled" && fwdRes.value.forwardingAddress) {
        setForwardingAddress(fwdRes.value.forwardingAddress);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const applications = useMemo(() => {
    const demo = snapshot.setup.samplesDismissed
      ? snapshot.applications.filter((a) => !a.demo)
      : snapshot.applications.length > 0
        ? snapshot.applications
        : DEMO_APPLICATIONS;
    const merged = [...savedApps];
    for (const app of demo) {
      if (!merged.some((m) => m.id === app.id)) merged.push(app);
    }
    return merged;
  }, [savedApps, snapshot.applications, snapshot.setup.samplesDismissed]);

  const visibleReplies = useMemo(() => {
    const merged = [...serverReplies];
    for (const r of snapshot.replies) {
      if (!merged.some((m) => m.id === r.id)) {
        merged.push(r);
      }
    }
    return merged.filter((r) => {
      if (snapshot.setup.samplesDismissed) {
        const app = snapshot.applications.find((a) => a.id === r.matchedApplicationId);
        if (app?.demo) return false;
        if (r.id.startsWith("demo-")) return false;
      }
      return r.reviewStatus !== "dismissed";
    });
  }, [serverReplies, snapshot, snapshot.setup.samplesDismissed]);

  const filtered = useMemo(() => {
    if (tab === "watch") {
      return visibleReplies.filter((r) => r.scamRisk !== "low");
    }
    if (tab === "needs_you") {
      return visibleReplies.filter(
        (r) => r.reviewStatus === "unread" || r.reviewStatus === "needs_review"
      );
    }
    if (tab === "all") return visibleReplies;
    return [];
  }, [tab, visibleReplies]);

  const quiet = useMemo(
    () => quietApplications({ ...snapshot, applications }, nowMs),
    [snapshot, applications, nowMs]
  );

  const selected =
    visibleReplies.find((r) => r.id === selectedId) ??
    (tab !== "quiet" ? filtered[0] ?? null : null);

  useEffect(() => {
    if (!selected || selected.notificationSeen) return;
    writeRepliesState(markReplySeen(readRepliesState(), selected.id));
  }, [selected?.id, selected?.notificationSeen]);

  function setQuery(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    next.delete("view");
    const qs = next.toString();
    router.replace(qs ? `/replies?${qs}` : "/replies");
  }

  function handleSetupComplete(setup: RepliesSetupState) {
    writeRepliesState(completeSetup(readRepliesState(), setup));
    router.replace("/replies?tab=needs_you");
  }

  function persistReplyPatch(id: string, patch: Partial<EmployerReply>) {
    setServerReplies((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
    writeRepliesState(updateReply(readRepliesState(), id, patch));
  }

  function handleApiCreated(reply: EmployerReply) {
    setServerReplies((prev) => [reply, ...prev.filter((r) => r.id !== reply.id)]);
    setToast("Analyzed and saved to Needs you. Nothing was sent.");
    setQuery({ tab: "needs_you", id: reply.id });
  }

  function handlePasteSave(payload: {
    senderName: string;
    senderEmail: string;
    subject: string;
    body: string;
    analysis: ClassifyResult;
    matchedApplicationId: string | null;
  }) {
    const reply: EmployerReply = {
      id: newReplyId(),
      source: "paste",
      senderName: payload.senderName,
      senderEmail: payload.senderEmail,
      subject: payload.subject,
      body: payload.body,
      receivedAt: new Date().toISOString(),
      matchedApplicationId: payload.matchedApplicationId,
      matchConfidence: payload.analysis.matchConfidence,
      matchNeedsConfirm: payload.analysis.matchNeedsConfirm,
      category: payload.analysis.category,
      summary: payload.analysis.summary,
      scamRisk: payload.analysis.scamRisk,
      scamWarnings: payload.analysis.scamWarnings,
      proposedActions: payload.analysis.proposedActions,
      proposedOutcomeStage: payload.analysis.proposedOutcomeStage,
      gentleMessage: payload.analysis.gentleMessage,
      reviewStatus: "unread",
      approvedActionKinds: [],
      notificationSeen: false,
    };
    writeRepliesState(addReply(readRepliesState(), reply));
    setToast("Added to Needs you. Nothing was sent.");
    setQuery({ tab: "needs_you", id: reply.id });
  }

  async function handleApprove(
    reply: EmployerReply,
    kinds: ProposedActionKind[],
    drafts: Partial<Record<ProposedActionKind, string>>
  ) {
    const isServerReply = !reply.id.startsWith("demo-") && !reply.id.startsWith("reply-");
    const statusKind = kinds.includes("update_status");

    if (isServerReply) {
      try {
        const res = await apiFetch<{ reply: EmailReplyDto }>(
          `/api/email/replies/${encodeURIComponent(reply.id)}/action`,
          {
            method: "POST",
            body: JSON.stringify({
              action: "approve",
              editedDraftBody: drafts.draft_reply,
              applyStatusUpdate: statusKind,
            }),
          }
        );
        const updated = mapEmailReplyDtoToUi(res.reply);
        setServerReplies((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        setToast("Approved and saved. No email was sent.");
        return;
      } catch (err) {
        setToast(err instanceof Error ? err.message : "Could not approve reply.");
        return;
      }
    }

    const withDrafts: EmployerReply = {
      ...reply,
      proposedActions: reply.proposedActions.map((action) =>
        drafts[action.kind]
          ? { ...action, draftBody: drafts[action.kind] }
          : action
      ),
    };
    writeRepliesState(
      applyApprovedActions(
        readRepliesState(),
        withDrafts,
        kinds,
        new Date().toISOString()
      )
    );

    const realId =
      reply.matchedApplicationId &&
      !reply.matchedApplicationId.startsWith("demo-")
        ? reply.matchedApplicationId
        : null;
    const outcome = reply.proposedActions.find((a) => a.kind === "update_status")
      ?.outcomeStage;
    if (statusKind && realId && outcome) {
      try {
        await apiFetch(`/api/opportunities/saved/${encodeURIComponent(realId)}`, {
          method: "PATCH",
          body: JSON.stringify({ outcomeStage: outcome }),
        });
      } catch {
        // Local hub still updated; pipeline patch is best-effort.
      }
    }
    setToast("Approved. No email was sent.");
  }

  function handleForwardSimulate() {
    const sample = applications[0];
    const analysis = classifyEmployerEmail({
      senderName: "Campus recruiting",
      senderEmail: sample ? `careers@${sample.organization.replace(/\s+/g, "").toLowerCase()}.example` : "careers@example.org",
      subject: sample
        ? `We received your application — ${sample.title}`
        : "We received your application",
      body: "Thank you for applying. We have received your application and it is under review. You do not need to reply.",
      applications,
    });
    handlePasteSave({
      senderName: "Campus recruiting",
      senderEmail: "careers@example.org",
      subject: analysis.summary ? (sample ? `We received your application — ${sample.title}` : "We received your application") : "We received your application",
      body: "Thank you for applying. We have received your application and it is under review. You do not need to reply.",
      analysis,
      matchedApplicationId: analysis.matchedApplicationId,
    });
    setToast("Forwarded message landed in the hub (preview).");
  }

  if (showSetup) {
    return (
      <RepliesSetup
        initial={
          forwardingAddress
            ? { ...snapshot.setup, forwardAddress: forwardingAddress }
            : snapshot.setup
        }
        onComplete={handleSetupComplete}
        onSkipToInbox={
          snapshot.setup.completed
            ? () => router.replace("/replies")
            : undefined
        }
      />
    );
  }

  const selectedApp = selected
    ? applications.find((a) => a.id === selected.matchedApplicationId) ?? null
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="EMPLOYER REPLIES"
        title="Replies"
        description="Employer mail, matched to the job you applied for. An agent proposes the next step. You approve — nothing is sent without you."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setPasteOpen(true)}>
              Paste email
            </Button>
            <Button
              variant="secondary"
              onClick={() => router.replace("/replies?view=setup")}
            >
              Setup
            </Button>
          </div>
        }
        below={
          <p className="text-xs text-[var(--ink-secondary)]">
            Intake: paste always on
            {snapshot.setup.forwardEnabled
              ? ` · forwarding ${snapshot.setup.forwardAddress}`
              : " · forwarding off"}
            {snapshot.setup.inboxLaterNoted ? " · inbox connect later" : ""}
          </p>
        }
      />

      {!snapshot.setup.samplesDismissed &&
      visibleReplies.some((r) => r.id.startsWith("demo-")) ? (
        <InlineStatus
          variant="info"
          title="Sample replies so you can try the flow"
          message="They are labeled in the list. Remove them when you start pasting your own mail."
          actionLabel="Remove samples"
          onAction={() => {
            const current = readRepliesState();
            writeRepliesState({
              ...current,
              setup: { ...current.setup, samplesDismissed: true },
            });
          }}
        />
      ) : null}

      <Tabs<InboxTab>
        ariaLabel="Reply inbox"
        variant="underline"
        activeTab={tab}
        onChange={(id) => setQuery({ tab: id, id: null })}
        items={[
          { id: "needs_you", label: "Needs you", count: needsYouCount({ ...snapshot, replies: visibleReplies }) },
          { id: "all", label: "All replies", count: visibleReplies.length },
          { id: "quiet", label: "Quiet", count: quiet.length },
          {
            id: "watch",
            label: "Scam watch",
            count: visibleReplies.filter((r) => r.scamRisk !== "low").length,
          },
        ]}
      />

      {tab === "quiet" ? (
        <div className="space-y-3">
          {quiet.length === 0 ? (
            <EmptyState
              title="No quiet applications"
              description={`Once ${QUIET_DAYS_THRESHOLD} days pass with no employer reply, we will suggest a follow-up draft here.`}
            />
          ) : (
            quiet.map((row) => {
              const draft = buildFollowUpDraft(row.application);
              const related = repliesForApplication(
                { ...snapshot, applications },
                row.application.id
              );
              return (
                <Card key={row.application.id}>
                  <CardSection className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[var(--ink)]">
                          {row.application.title}
                        </p>
                        <p className="text-xs text-[var(--ink-secondary)]">
                          {row.application.organization} · no reply for{" "}
                          {row.quietDays} days
                        </p>
                      </div>
                      <StatusPill token="CLOSING_SOON" label="Nudge" />
                    </div>
                    <ApplicationTimeline
                      application={row.application}
                      replies={related}
                      compact
                    />
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {draft.detail}
                    </p>
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        if (!draft.draftBody) return;
                        try {
                          await navigator.clipboard.writeText(draft.draftBody);
                          setCopiedFollowUp(row.application.id);
                          setToast("Follow-up draft copied. Send it from your own inbox.");
                        } catch {
                          setToast("Could not copy. Select the draft manually.");
                        }
                      }}
                    >
                      {copiedFollowUp === row.application.id
                        ? "Draft copied"
                        : "Copy follow-up draft"}
                    </Button>
                  </CardSection>
                </Card>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:items-start">
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)] overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title={tab === "watch" ? "Nothing on scam watch" : "No replies here yet"}
                  description="Paste an email you already have, or forward the next one to your hub address."
                  actionLabel="Paste email"
                  onAction={() => setPasteOpen(true)}
                  secondaryActionLabel={
                    snapshot.setup.forwardEnabled ? "Preview a forward" : undefined
                  }
                  onSecondaryAction={
                    snapshot.setup.forwardEnabled ? handleForwardSimulate : undefined
                  }
                />
              </div>
            ) : (
              filtered.map((reply) => {
                const app = applications.find(
                  (a) => a.id === reply.matchedApplicationId
                );
                const active = selected?.id === reply.id;
                return (
                  <button
                    key={reply.id}
                    type="button"
                    onClick={() => setQuery({ tab, id: reply.id })}
                    className={`w-full px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      active
                        ? "bg-[var(--accent-soft)]/60"
                        : "hover:bg-[var(--surface-muted)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--ink)]">
                        {app?.organization ?? reply.senderName}
                      </p>
                      <span className="shrink-0 tabular-mono text-[10px] text-[var(--ink-muted)]">
                        {formatRelative(reply.receivedAt, nowMs)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[var(--ink-secondary)]">
                      {reply.subject}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <StatusPill
                        token={
                          reply.scamRisk === "high"
                            ? "MISSING"
                            : reply.reviewStatus === "approved"
                              ? "MATCHED"
                              : "NEEDS_CONFIRMATION"
                        }
                        label={CATEGORY_LABEL[reply.category]}
                      />
                      {reply.id.startsWith("demo-") ? (
                        <Badge tone="dashed">Sample</Badge>
                      ) : null}
                      {!app ? <Badge tone="neutral">Unmatched</Badge> : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="min-w-0">
            {selected ? (
              <ReplyDetail
                key={selected.id}
                reply={selected}
                application={selectedApp}
                applications={applications}
                relatedReplies={
                  selected.matchedApplicationId
                    ? repliesForApplication(
                        { ...snapshot, applications },
                        selected.matchedApplicationId
                      )
                    : [selected]
                }
                onMatch={(applicationId) =>
                  persistReplyPatch(selected.id, {
                    matchedApplicationId: applicationId,
                    matchNeedsConfirm: false,
                  })
                }
                onApprove={(kinds, drafts) =>
                  void handleApprove(selected, kinds, drafts)
                }
                onDismiss={() => {
                  const id = selected.id;
                  const isServerReply = !id.startsWith("demo-") && !id.startsWith("reply-");
                  persistReplyPatch(id, {
                    reviewStatus: "dismissed",
                    notificationSeen: true,
                  });
                  if (isServerReply) {
                    void apiFetch(`/api/email/replies/${encodeURIComponent(id)}/action`, {
                      method: "POST",
                      body: JSON.stringify({ action: "dismiss" }),
                    }).catch(() => {});
                  }
                  setQuery({ tab, id: null });
                }}
              />
            ) : (
              <EmptyState
                title="Select a reply"
                description="Choose a message on the left, or paste one to get a proposed action."
                actionLabel="Paste email"
                onAction={() => setPasteOpen(true)}
              />
            )}
          </div>
        </div>
      )}

      {snapshot.reminders.length > 0 ? (
        <Card>
          <CardSection className="space-y-2">
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              Reminders you approved
            </h2>
            <ul className="divide-y divide-[var(--border)]">
              {snapshot.reminders.map((item) => (
                <li key={item.id} className="py-2 flex flex-wrap justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--ink)]">{item.title}</span>
                  <span className="tabular-mono text-[var(--ink-muted)]">
                    {item.at.replace("T", " ").slice(0, 16)}
                  </span>
                </li>
              ))}
            </ul>
          </CardSection>
        </Card>
      ) : null}

      <PasteEmailDrawer
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        applications={applications}
        onSave={handlePasteSave}
        onApiSaved={handleApiCreated}
      />

      {toast ? (
        <Toast message={toast} onDismiss={() => setToast(null)} />
      ) : null}
    </div>
  );
}
