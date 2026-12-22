import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SkeletonRow } from "@/components/ui/skeleton";
import { getServerCookieSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getDeadlineSummary } from "@/lib/deadline-utils";
import {
  getUserChatSessionMessages,
  listChatSessions,
  type PersistedChatMessageDto,
} from "@/lib/services/chat-service";
import {
  getCurrentEpochMs,
  listSavedOpportunities,
} from "@/lib/services/opportunity-service";
import {
  ChatWorkspace,
  type ChatSessionSummary,
} from "@/components/chat-workspace";

export const metadata: Metadata = {
  title: "AI Chat · OpportunityHub",
};

async function ChatContent({
  searchParams,
}: {
  searchParams?: Promise<{ opportunityId?: string; title?: string; session?: string }>;
}) {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const resolvedParams = searchParams ? await searchParams : {};
  const oppId = resolvedParams.opportunityId?.trim() || null;
  const requestedSessionId = !oppId
    ? resolvedParams.session?.trim() || null
    : null;

  const [rows, saved, matchedSnapshot, matchedSaved, loadedThread] =
    await Promise.all([
      listChatSessions(session.user.id),
      listSavedOpportunities(session.user.id),
      oppId
        ? prisma.eligibilityAssessmentRecord.findFirst({
            where: { userId: session.user.id, opportunityId: oppId },
            orderBy: { evaluatedAt: "desc" },
          })
        : Promise.resolve(null),
      oppId
        ? prisma.savedOpportunity.findFirst({
            where: { userId: session.user.id, opportunityId: oppId },
          })
        : Promise.resolve(null),
      requestedSessionId
        ? getUserChatSessionMessages(session.user.id, requestedSessionId).catch(
            () => null
          )
        : Promise.resolve(null),
    ]);

  const nowMs = getCurrentEpochMs();
  const closingSoonCount = saved.filter((item) => {
    if (item.status === "Submitted" || !item.deadline) return false;
    const dl = getDeadlineSummary(item.deadline, item.status, nowMs);
    return dl.urgency === "urgent";
  }).length;

  const starterPrompts = [
    closingSoonCount > 0
      ? `Which of my ${closingSoonCount} urgent saved role(s) should I apply to first?`
      : "Find active opportunities that match my confirmed profile",
    "How does my confirmed CV experience align with matching roles?",
    "What one skill would make me eligible for more opportunities?",
  ];

  const verifiedTitle =
    matchedSaved?.title ?? matchedSnapshot?.title ?? null;
  const verifiedOrg =
    matchedSaved?.organization ?? matchedSnapshot?.organization ?? null;

  const initialPrefillPrompt = verifiedTitle
    ? `Am I a good fit for ${verifiedTitle}${
        verifiedOrg ? ` at ${verifiedOrg}` : ""
      }? What should I confirm or improve before applying?`
    : resolvedParams.title?.trim()
      ? `Am I a good fit for ${resolvedParams.title.trim()}? What should I improve?`
      : "";

  const initialSessions: ChatSessionSummary[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    turnCount: row.turnCount,
    updatedAt: row.updatedAt.toISOString(),
  }));

  const savedOpportunityIds = saved
    .map((s) => s.opportunityId)
    .filter((id): id is string => Boolean(id));

  const initialMessages: PersistedChatMessageDto[] =
    loadedThread?.messages ?? [];

  return (
    <ChatWorkspace
      initialSessions={initialSessions}
      initialSessionId={loadedThread?.session.id ?? null}
      initialMessages={initialMessages}
      initialSavedOpportunityIds={savedOpportunityIds}
      starterPrompts={starterPrompts}
      initialPrefillPrompt={initialPrefillPrompt}
    />
  );
}

export default function ChatPage({
  searchParams,
}: {
  searchParams?: Promise<{ opportunityId?: string; title?: string; session?: string }>;
}) {
  return (
    <Suspense fallback={<SkeletonRow />}>
      <ChatContent searchParams={searchParams} />
    </Suspense>
  );
}
