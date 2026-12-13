import { randomBytes, timingSafeEqual } from "node:crypto";
import type { EmailReply, SavedOpportunity } from "@prisma/client";
import { analyzeEmailReply } from "@/lib/ai-client";
import { defaultGmailProvider } from "@/lib/email/gmail-provider";
import { ServiceError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { decryptToken } from "@/lib/security/token-crypto";
import { refreshEmailAccountToken } from "@/lib/services/email-account-service";
import { getProfileForUser, toFastApiCandidatePayload } from "@/lib/services/profile-service";
import type { EmailAnalysisResult } from "@/lib/types/ai";

export interface EmailReplyDto {
  id: string;
  userId: string;
  savedOpportunityId: string | null;
  matchedApplication: {
    id: string;
    title: string;
    organization: string;
    status: string;
    outcomeStage: string;
  } | null;
  ingestionSource: string;
  sender: string;
  subject: string;
  bodyText: string;
  receivedAt: string;
  category: string;
  scamRisk: string;
  scamWarnings: string[];
  summary: string;
  proposedOutcomeStage: string | null;
  proposedActionSummary: string;
  proposedDraftSubject: string | null;
  proposedDraftBody: string | null;
  proposedEventTitle: string | null;
  proposedEventDate: string | null;
  gentleMessage: string | null;
  approvalStatus: "pending" | "approved" | "dismissed";
  approvedAt: string | null;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IngestEmailReplyInput {
  sender?: string;
  subject?: string;
  rawBody: string;
  receivedAt?: string | null;
  ingestionSource?: "paste" | "forward" | "gmail";
  externalMessageId?: string | null;
  savedOpportunityId?: string | null;
}

export interface ReviewEmailReplyInput {
  action: "approve" | "dismiss";
  editedDraftBody?: string | null;
  applyStatusUpdate?: boolean;
}

export type TimelineStageKey =
  | "applied"
  | "acknowledged"
  | "assessment"
  | "interview"
  | "decision";

export interface ApplicationTimelineStep {
  stage: TimelineStageKey;
  label: string;
  reached: boolean;
  timestamp: string | null;
  sourceReplyId?: string | null;
}

export interface ApplicationTimelineDto {
  savedOpportunityId: string;
  title: string;
  organization: string;
  status: string;
  outcomeStage: string;
  submittedAt: string | null;
  lastReplyAt: string | null;
  daysSinceLastActivity: number | null;
  steps: ApplicationTimelineStep[];
}

export interface FollowUpNudgeDto {
  savedOpportunityId: string;
  title: string;
  organization: string;
  daysWaiting: number;
  suggestedSubject: string;
  suggestedBody: string;
  requiresHumanApproval: true;
}

function parseWarnings(rawJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function serializeEmailReply(
  row: EmailReply & {
    savedOpportunity?: Pick<
      SavedOpportunity,
      "id" | "title" | "organization" | "status" | "outcomeStage"
    > | null;
  }
): EmailReplyDto {
  return {
    id: row.id,
    userId: row.userId,
    savedOpportunityId: row.savedOpportunityId,
    matchedApplication: row.savedOpportunity
      ? {
          id: row.savedOpportunity.id,
          title: row.savedOpportunity.title,
          organization: row.savedOpportunity.organization,
          status: row.savedOpportunity.status,
          outcomeStage: row.savedOpportunity.outcomeStage,
        }
      : null,
    ingestionSource: row.ingestionSource,
    sender: row.sender,
    subject: row.subject,
    bodyText: row.bodyText,
    receivedAt: row.receivedAt.toISOString(),
    category: row.category,
    scamRisk: row.scamRisk,
    scamWarnings: parseWarnings(row.scamWarningsJson),
    summary: row.summary,
    proposedOutcomeStage: row.proposedOutcomeStage,
    proposedActionSummary: row.proposedActionSummary,
    proposedDraftSubject: row.proposedDraftSubject,
    proposedDraftBody: row.proposedDraftBody,
    proposedEventTitle: row.proposedEventTitle,
    proposedEventDate: row.proposedEventDate,
    gentleMessage: row.gentleMessage,
    approvalStatus: row.approvalStatus as "pending" | "approved" | "dismissed",
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
    isRead: Boolean(row.isRead),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function fallbackMatchApplicationId(
  savedApps: Array<Pick<SavedOpportunity, "id" | "title" | "organization">>,
  sender: string,
  subject: string,
  body: string
): string | null {
  const haystack = `${sender}\n${subject}\n${body}`.toLowerCase();
  let bestId: string | null = null;
  let bestScore = 0;

  for (const app of savedApps) {
    const org = app.organization.trim().toLowerCase();
    const title = app.title.trim().toLowerCase();
    let score = 0;
    if (org.length >= 2 && haystack.includes(org)) {
      score += 3;
    }
    if (title.length >= 3 && haystack.includes(title)) {
      score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = app.id;
    }
  }
  return bestScore >= 2 ? bestId : null;
}

export async function getOrCreateForwardingAddress(userId: string): Promise<{
  forwardingToken: string;
  forwardingAddress: string;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { forwardingToken: true },
  });
  if (!user) {
    throw new ServiceError(404, "User not found.", "USER_NOT_FOUND");
  }

  let token = user.forwardingToken;
  if (!token) {
    token = randomBytes(12).toString("hex");
    await prisma.user.update({
      where: { id: userId },
      data: { forwardingToken: token },
    });
  }

  const domain =
    process.env.EMAIL_FORWARDING_DOMAIN?.trim() || "inbound.opportunityhub.app";
  return {
    forwardingToken: token,
    forwardingAddress: `replies+${token}@${domain}`,
  };
}

export async function ingestEmailReplyForUser(
  userId: string,
  input: IngestEmailReplyInput
): Promise<EmailReplyDto> {
  const rawBody = typeof input.rawBody === "string" ? input.rawBody.trim() : "";
  const subject = typeof input.subject === "string" ? input.subject.trim() : "";
  const sender = typeof input.sender === "string" ? input.sender.trim() : "";

  if (!rawBody && !subject) {
    throw new ServiceError(
      400,
      "Paste or forward an email subject or body.",
      "VALIDATION_ERROR"
    );
  }

  const [profile, savedApps] = await Promise.all([
    getProfileForUser(userId),
    prisma.savedOpportunity.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 30,
      select: {
        id: true,
        title: true,
        organization: true,
        status: true,
        outcomeStage: true,
      },
    }),
  ]);

  if (
    input.savedOpportunityId &&
    !savedApps.some((app) => app.id === input.savedOpportunityId)
  ) {
    throw new ServiceError(
      404,
      "Target saved application was not found.",
      "SAVED_OPPORTUNITY_NOT_FOUND"
    );
  }

  const analysis: EmailAnalysisResult = await analyzeEmailReply({
    sender,
    subject,
    raw_body: rawBody || subject,
    received_at: input.receivedAt ?? null,
    candidate: toFastApiCandidatePayload(profile),
    saved_applications: savedApps.map((app) => ({
      id: app.id,
      title: app.title,
      organization: app.organization,
      status: app.status,
      outcome_stage: app.outcomeStage,
    })),
  });

  const matchedId =
    input.savedOpportunityId ??
    (analysis.matched_application_id &&
    savedApps.some((app) => app.id === analysis.matched_application_id)
      ? analysis.matched_application_id
      : fallbackMatchApplicationId(savedApps, sender, subject, rawBody));

  const parsedDate =
    input.receivedAt && !Number.isNaN(Date.parse(input.receivedAt))
      ? new Date(input.receivedAt)
      : new Date();

  const created = await prisma.emailReply.create({
    data: {
      userId,
      savedOpportunityId: matchedId,
      ingestionSource: input.ingestionSource ?? "paste",
      externalMessageId: input.externalMessageId ?? null,
      sender,
      subject,
      bodyText: rawBody || subject,
      receivedAt: parsedDate,
      category: analysis.category,
      scamRisk: analysis.scam_risk,
      scamWarningsJson: JSON.stringify(analysis.scam_warnings ?? []),
      summary: analysis.summary,
      proposedOutcomeStage: analysis.proposed_outcome_stage,
      proposedActionSummary: analysis.proposed_action_summary,
      proposedDraftSubject: analysis.proposed_draft_subject,
      proposedDraftBody: analysis.proposed_draft_body,
      proposedEventTitle: analysis.proposed_event_title,
      proposedEventDate: analysis.proposed_event_date,
      gentleMessage: analysis.gentle_message,
      approvalStatus: "pending",
      isRead: false,
    },
    include: {
      savedOpportunity: {
        select: {
          id: true,
          title: true,
          organization: true,
          status: true,
          outcomeStage: true,
        },
      },
    },
  });

  return serializeEmailReply(created);
}

export function extractForwardingTokenFromAddress(toAddress: string): string | null {
  const match = /replies\+([a-f0-9]{12,64})@/i.exec(toAddress || "");
  return match ? match[1].toLowerCase() : null;
}

export function verifyInboundWebhookSecret(providedSecret: string | null): void {
  const expected = process.env.EMAIL_INBOUND_WEBHOOK_SECRET?.trim();
  if (!expected) {
    throw new ServiceError(
      503,
      "Inbound email forwarding webhook is not configured.",
      "WEBHOOK_NOT_CONFIGURED"
    );
  }
  const provided = (providedSecret ?? "").trim();
  const bufA = Buffer.from(provided, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (!provided || bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) {
    throw new ServiceError(401, "Invalid inbound webhook secret.", "UNAUTHORIZED");
  }
}

export async function ingestForwardedEmailForAddress(input: {
  toAddress: string;
  sender?: string;
  subject?: string;
  rawBody: string;
  receivedAt?: string | null;
}): Promise<EmailReplyDto> {
  const token = extractForwardingTokenFromAddress(input.toAddress);
  if (!token) {
    throw new ServiceError(
      400,
      "Forwarding address does not contain a valid reply token.",
      "INVALID_FORWARDING_ADDRESS"
    );
  }
  const user = await prisma.user.findUnique({
    where: { forwardingToken: token },
    select: { id: true },
  });
  if (!user) {
    throw new ServiceError(404, "Unknown forwarding address.", "UNKNOWN_FORWARDING_ADDRESS");
  }
  return ingestEmailReplyForUser(user.id, {
    sender: input.sender,
    subject: input.subject,
    rawBody: input.rawBody,
    receivedAt: input.receivedAt,
    ingestionSource: "forward",
  });
}

export async function listEmailRepliesForUser(
  userId: string,
  options?: {
    unreadOnly?: boolean;
    savedOpportunityId?: string;
    limit?: number;
    offset?: number;
  }
): Promise<{ replies: EmailReplyDto[]; unreadCount: number }> {
  const take =
    options?.limit !== undefined
      ? Math.min(Math.max(Math.trunc(options.limit), 1), 200)
      : 50;
  const skip =
    options?.offset !== undefined
      ? Math.max(Math.trunc(options.offset), 0)
      : 0;

  const [rows, unreadCount] = await Promise.all([
    prisma.emailReply.findMany({
      where: {
        userId,
        ...(options?.unreadOnly ? { isRead: false } : {}),
        ...(options?.savedOpportunityId
          ? { savedOpportunityId: options.savedOpportunityId }
          : {}),
      },
      include: {
        savedOpportunity: {
          select: {
            id: true,
            title: true,
            organization: true,
            status: true,
            outcomeStage: true,
          },
        },
      },
      orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }],
      take,
      skip,
    }),
    prisma.emailReply.count({
      where: { userId, isRead: false },
    }),
  ]);

  return {
    replies: rows.map(serializeEmailReply),
    unreadCount,
  };
}

export async function reviewEmailReplyAction(
  userId: string,
  replyId: string,
  input: ReviewEmailReplyInput
): Promise<EmailReplyDto> {
  if (input.action !== "approve" && input.action !== "dismiss") {
    throw new ServiceError(
      400,
      "Action must be 'approve' or 'dismiss'.",
      "VALIDATION_ERROR"
    );
  }

  const existing = await prisma.emailReply.findFirst({
    where: { id: replyId, userId },
  });
  if (!existing) {
    throw new ServiceError(404, "Email reply not found.", "EMAIL_REPLY_NOT_FOUND");
  }

  const now = new Date();
  const nextStatus = input.action === "approve" ? "approved" : "dismissed";
  const shouldUpdateStage =
    input.action === "approve" &&
    input.applyStatusUpdate !== false &&
    Boolean(existing.savedOpportunityId) &&
    Boolean(existing.proposedOutcomeStage);

  const updated = await prisma.$transaction(async (tx) => {
    if (shouldUpdateStage && existing.savedOpportunityId && existing.proposedOutcomeStage) {
      await tx.savedOpportunity.updateMany({
        where: { id: existing.savedOpportunityId, userId },
        data: { outcomeStage: existing.proposedOutcomeStage },
      });
    }

    return tx.emailReply.update({
      where: { id: existing.id },
      data: {
        approvalStatus: nextStatus,
        approvedAt: input.action === "approve" ? now : null,
        isRead: true,
        ...(typeof input.editedDraftBody === "string"
          ? { proposedDraftBody: input.editedDraftBody }
          : {}),
      },
      include: {
        savedOpportunity: {
          select: {
            id: true,
            title: true,
            organization: true,
            status: true,
            outcomeStage: true,
          },
        },
      },
    });
  });

  return serializeEmailReply(updated);
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export async function getApplicationTimelineAndNudges(
  userId: string,
  staleDays = 7,
  now: Date = new Date()
): Promise<{
  timelines: ApplicationTimelineDto[];
  nudges: FollowUpNudgeDto[];
}> {
  const [savedApps, replies] = await Promise.all([
    prisma.savedOpportunity.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
    prisma.emailReply.findMany({
      where: { userId, savedOpportunityId: { not: null } },
      orderBy: { receivedAt: "asc" },
    }),
  ]);

  const repliesByApp = new Map<string, EmailReply[]>();
  for (const r of replies) {
    if (!r.savedOpportunityId) continue;
    const list = repliesByApp.get(r.savedOpportunityId) ?? [];
    list.push(r);
    repliesByApp.set(r.savedOpportunityId, list);
  }

  const timelines: ApplicationTimelineDto[] = [];
  const nudges: FollowUpNudgeDto[] = [];

  for (const app of savedApps) {
    const appReplies = repliesByApp.get(app.id) ?? [];
    const findFirstByCategories = (cats: string[]) =>
      appReplies.find((r) => cats.includes(r.category));

    const ackReply = findFirstByCategories(["confirmation"]);
    const assessReply = findFirstByCategories(["assessment", "document_request"]);
    const interviewReply = findFirstByCategories(["interview_invite"]);
    const decisionReply = findFirstByCategories(["offer", "rejection"]);

    const isSubmitted = app.status === "Submitted" || Boolean(app.submittedAt);
    const appliedTs = app.submittedAt
      ? app.submittedAt.toISOString()
      : isSubmitted
      ? app.updatedAt.toISOString()
      : null;

    const latestReply = appReplies[appReplies.length - 1] ?? null;
    const lastActivityDate =
      latestReply?.receivedAt ?? app.submittedAt ?? (isSubmitted ? app.updatedAt : null);
    const daysSinceLastActivity = lastActivityDate
      ? Math.max(0, Math.floor((now.getTime() - lastActivityDate.getTime()) / MS_PER_DAY))
      : null;

    timelines.push({
      savedOpportunityId: app.id,
      title: app.title,
      organization: app.organization,
      status: app.status,
      outcomeStage: app.outcomeStage,
      submittedAt: app.submittedAt ? app.submittedAt.toISOString() : null,
      lastReplyAt: latestReply ? latestReply.receivedAt.toISOString() : null,
      daysSinceLastActivity,
      steps: [
        {
          stage: "applied",
          label: "Applied",
          reached: isSubmitted,
          timestamp: appliedTs,
        },
        {
          stage: "acknowledged",
          label: "Acknowledged",
          reached: Boolean(ackReply),
          timestamp: ackReply ? ackReply.receivedAt.toISOString() : null,
          sourceReplyId: ackReply?.id ?? null,
        },
        {
          stage: "assessment",
          label: "Assessment / Docs",
          reached: Boolean(assessReply) || app.outcomeStage === "Screening",
          timestamp: assessReply ? assessReply.receivedAt.toISOString() : null,
          sourceReplyId: assessReply?.id ?? null,
        },
        {
          stage: "interview",
          label: "Interview",
          reached: Boolean(interviewReply) || app.outcomeStage === "Interviewing",
          timestamp: interviewReply ? interviewReply.receivedAt.toISOString() : null,
          sourceReplyId: interviewReply?.id ?? null,
        },
        {
          stage: "decision",
          label: "Decision",
          reached:
            Boolean(decisionReply) ||
            app.outcomeStage === "Offer" ||
            app.outcomeStage === "Rejected",
          timestamp: decisionReply ? decisionReply.receivedAt.toISOString() : null,
          sourceReplyId: decisionReply?.id ?? null,
        },
      ],
    });

    const isTerminal =
      app.outcomeStage === "Offer" || app.outcomeStage === "Rejected";
    if (
      isSubmitted &&
      !isTerminal &&
      daysSinceLastActivity !== null &&
      daysSinceLastActivity >= staleDays
    ) {
      nudges.push({
        savedOpportunityId: app.id,
        title: app.title,
        organization: app.organization,
        daysWaiting: daysSinceLastActivity,
        suggestedSubject: `Following up on ${app.title} application`,
        suggestedBody: `Hello ${app.organization} Recruiting Team,\n\nI hope you're doing well. I applied for the ${app.title} role ${daysSinceLastActivity} days ago and wanted to briefly follow up to express my continued enthusiasm and ask if there are any updates on the timeline.\n\nThank you for your time and consideration.`,
        requiresHumanApproval: true,
      });
    }
  }

  return { timelines, nudges };
}

export async function syncGmailAccountReplies(
  accountId: string,
  userId: string,
  maxResults = 10
): Promise<{
  accountId: string;
  fetchedCount: number;
  importedCount: number;
  skippedCount: number;
  replies: EmailReplyDto[];
}> {
  let account = await prisma.emailAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!account) {
    throw new ServiceError(404, "Email account not found.", "EMAIL_ACCOUNT_NOT_FOUND");
  }
  if (account.connectionStatus !== "connected") {
    throw new ServiceError(
      400,
      `Email account status is '${account.connectionStatus}'. Reconnect Gmail before syncing.`,
      "EMAIL_ACCOUNT_NOT_CONNECTED"
    );
  }

  const expiresSoon =
    account.tokenExpiresAt && account.tokenExpiresAt.getTime() <= Date.now() + 60_000;
  if (expiresSoon && account.encryptedRefreshToken) {
    await refreshEmailAccountToken(account.id, userId);
    account = (await prisma.emailAccount.findFirst({
      where: { id: accountId, userId },
    }))!;
  }

  const accessToken = decryptToken(account.encryptedAccessToken);
  const messages = await defaultGmailProvider.fetchRecentMessages(accessToken, {
    maxResults,
  });

  const existingIds = new Set(
    (
      await prisma.emailReply.findMany({
        where: {
          userId,
          externalMessageId: { in: messages.map((m) => m.externalMessageId) },
        },
        select: { externalMessageId: true },
      })
    )
      .map((row) => row.externalMessageId)
      .filter((id): id is string => Boolean(id))
  );

  const imported: EmailReplyDto[] = [];
  let skippedCount = 0;

  for (const msg of messages) {
    if (existingIds.has(msg.externalMessageId)) {
      skippedCount += 1;
      continue;
    }
    try {
      const dto = await ingestEmailReplyForUser(userId, {
        sender: msg.sender,
        subject: msg.subject,
        rawBody: msg.rawBody,
        receivedAt: msg.receivedAt,
        ingestionSource: "gmail",
        externalMessageId: msg.externalMessageId,
      });
      imported.push(dto);
    } catch {
      skippedCount += 1;
    }
  }

  await prisma.emailAccount.update({
    where: { id: account.id },
    data: {
      lastSyncedAt: new Date(),
      lastSyncError: null,
    },
  });

  return {
    accountId: account.id,
    fetchedCount: messages.length,
    importedCount: imported.length,
    skippedCount,
    replies: imported,
  };
}

export async function syncAllConnectedGmailAccounts(maxPerAccount = 10): Promise<{
  accountsProcessed: number;
  totalImported: number;
  errors: Array<{ accountId: string; error: string }>;
}> {
  const accounts = await prisma.emailAccount.findMany({
    where: { provider: "gmail", connectionStatus: "connected" },
    select: { id: true, userId: true },
    take: 50,
  });

  let totalImported = 0;
  const errors: Array<{ accountId: string; error: string }> = [];

  for (const acc of accounts) {
    try {
      const res = await syncGmailAccountReplies(acc.id, acc.userId, maxPerAccount);
      totalImported += res.importedCount;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sync failed.";
      errors.push({ accountId: acc.id, error: message });
      await prisma.emailAccount
        .update({
          where: { id: acc.id },
          data: { lastSyncError: message.slice(0, 500) },
        })
        .catch(() => {});
    }
  }

  return {
    accountsProcessed: accounts.length,
    totalImported,
    errors,
  };
}

export function verifyCronSecret(providedSecret: string | null): void {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    throw new ServiceError(503, "CRON_SECRET is not configured.", "CRON_NOT_CONFIGURED");
  }
  const provided = (providedSecret ?? "").trim();
  const bufA = Buffer.from(provided, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (!provided || bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) {
    throw new ServiceError(401, "Invalid cron secret.", "UNAUTHORIZED");
  }
}
