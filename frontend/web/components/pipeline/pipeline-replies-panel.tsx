"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { ApplicationTimeline } from "@/components/replies/application-timeline";
import {
  emptyState,
  readRepliesState,
  repliesForApplication,
  subscribeReplies,
} from "@/lib/replies/store";
import type { SavedApplicationOption } from "@/lib/replies/types";
import { CATEGORY_LABEL } from "@/lib/replies/types";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";

export function PipelineRepliesPanel({
  opportunityId,
  title,
  organization,
  outcomeStage,
  appliedAt,
}: {
  opportunityId: string;
  title: string;
  organization: string;
  outcomeStage: string;
  appliedAt: string | null;
}) {
  const state = useSyncExternalStore(
    subscribeReplies,
    readRepliesState,
    emptyState
  );

  const application = useMemo<SavedApplicationOption>(() => {
    const existing = state.applications.find(
      (app) =>
        app.id === opportunityId ||
        (app.organization.toLowerCase() === organization.toLowerCase() &&
          app.title.toLowerCase() === title.toLowerCase())
    );
    return (
      existing ?? {
        id: opportunityId,
        title,
        organization,
        outcomeStage,
        appliedAt,
      }
    );
  }, [state.applications, opportunityId, title, organization, outcomeStage, appliedAt]);

  const related = useMemo(() => {
    const byId = repliesForApplication(state, application.id);
    if (byId.length > 0) return byId;
    return state.replies.filter((reply) => {
      const hay = `${reply.subject} ${reply.body} ${reply.senderName}`.toLowerCase();
      return (
        hay.includes(organization.toLowerCase()) ||
        hay.includes(title.toLowerCase())
      );
    });
  }, [state, application.id, organization, title]);

  if (related.length === 0) {
    return (
      <EmptyState
        title="No employer replies for this job yet"
        description="Paste or forward the confirmation, test invite, or interview email so it sits on this timeline."
        actionLabel="Open Replies"
        actionHref="/replies"
      />
    );
  }

  return (
    <div className="space-y-4">
      <ApplicationTimeline application={application} replies={related} />
      <ul className="divide-y divide-[var(--border)] rounded-[12px] border border-[var(--border)]">
        {related.map((reply) => (
          <li key={reply.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[var(--ink)]">
                {reply.subject}
              </p>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {reply.senderName}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusPill
                token={reply.scamRisk === "high" ? "MISSING" : "COMMUNITY"}
                label={CATEGORY_LABEL[reply.category]}
              />
              <Link
                href={`/replies?id=${encodeURIComponent(reply.id)}&tab=all`}
                className="text-xs font-medium text-[var(--accent)] underline underline-offset-2"
              >
                Open
              </Link>
            </div>
          </li>
        ))}
      </ul>
      <Link
        href="/replies"
        className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
      >
        See all replies
      </Link>
    </div>
  );
}
