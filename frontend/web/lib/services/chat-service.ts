import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { clearChatSession, sendChatTurn } from "@/lib/ai-client";
import { ServiceError } from "@/lib/http";
import {
  getProfileForUser,
  toFastApiCandidatePayload,
} from "@/lib/services/profile-service";
import type {
  ChatResponsePayload,
  EligibilityReport,
  PipelineChatContextItem,
} from "@/lib/types/ai";

export interface SendChatInput {
  sessionId?: string;
  message: string;
}

export interface ChatTurnResult {
  session: {
    id: string;
    title: string;
    turnCount: number;
    updatedAt: string;
  };
  chat: ChatResponsePayload;
}

function buildChatTitle(message: string): string {
  const singleLine = message.replace(/\s+/g, " ").trim();
  if (singleLine.length <= 48) {
    return singleLine;
  }
  return `${singleLine.slice(0, 45).trimEnd()}...`;
}

async function buildPipelineContextForUser(
  userId: string
): Promise<PipelineChatContextItem[] | undefined> {
  if (!prisma.savedOpportunity?.findMany) {
    return undefined;
  }

  const savedRows = await prisma.savedOpportunity.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 8,
    select: {
      title: true,
      organization: true,
      status: true,
      deadline: true,
      opportunityId: true,
      lastOutcome: true,
      fitScore: true,
    },
  });

  if (savedRows.length === 0) {
    return [];
  }

  const assessments = prisma.eligibilityAssessmentRecord?.findMany
    ? await prisma.eligibilityAssessmentRecord.findMany({
        where: { userId },
        orderBy: { evaluatedAt: "desc" },
        take: 30,
        select: {
          opportunityId: true,
          title: true,
          organization: true,
          outcome: true,
          fitScore: true,
          eligibilityReportJson: true,
        },
      })
    : [];

  const byOpportunityId = new Map<string, (typeof assessments)[number]>();
  const byTitleOrg = new Map<string, (typeof assessments)[number]>();
  for (const row of assessments) {
    if (row.opportunityId && !byOpportunityId.has(row.opportunityId)) {
      byOpportunityId.set(row.opportunityId, row);
    }
    const key = `${row.organization.trim().toLowerCase()}::${row.title.trim().toLowerCase()}`;
    if (!byTitleOrg.has(key)) {
      byTitleOrg.set(key, row);
    }
  }

  return savedRows.map((saved) => {
    const key = `${saved.organization.trim().toLowerCase()}::${saved.title.trim().toLowerCase()}`;
    const matched =
      (saved.opportunityId
        ? byOpportunityId.get(saved.opportunityId)
        : undefined) ?? byTitleOrg.get(key);

    let report: EligibilityReport | null = null;
    if (matched?.eligibilityReportJson) {
      try {
        const parsed = JSON.parse(
          matched.eligibilityReportJson
        ) as EligibilityReport;
        if (parsed && typeof parsed.outcome === "string") {
          report = parsed;
        }
      } catch {
        report = null;
      }
    }

    return {
      title: saved.title,
      organization: saved.organization,
      status: saved.status,
      deadline: saved.deadline,
      last_outcome: report?.outcome ?? saved.lastOutcome ?? matched?.outcome ?? null,
      fit_score: saved.fitScore ?? matched?.fitScore ?? null,
      blocking_reasons: report?.blocking_reasons ?? [],
      confirmation_prompts: report?.confirmation_prompts ?? [],
      conflict_warnings: report?.conflict_warnings ?? [],
    };
  });
}

export async function listChatSessions(userId: string) {
  return prisma.chatSession.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      turnCount: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function sendUserChatTurn(
  userId: string,
  input: SendChatInput
): Promise<ChatTurnResult> {
  const message = typeof input.message === "string" ? input.message.trim() : "";
  if (!message) {
    throw new ServiceError(400, "message is required.", "VALIDATION_ERROR");
  }

  let existingSession: { id: string; externalSessionId: string; title: string } | null =
    null;

  if (input.sessionId) {
    existingSession = await prisma.chatSession.findFirst({
      where: { id: input.sessionId, userId },
      select: { id: true, externalSessionId: true, title: true },
    });
    if (!existingSession) {
      throw new ServiceError(404, "Chat session not found.", "NOT_FOUND");
    }
  }

  const profile = await getProfileForUser(userId);
  const candidate = toFastApiCandidatePayload(profile);
  const pipelineContext = await buildPipelineContextForUser(userId);
  const externalSessionId = existingSession?.externalSessionId ?? randomUUID();

  const chat = await sendChatTurn({
    session_id: externalSessionId,
    message,
    candidate,
    ...(pipelineContext !== undefined ? { pipeline_context: pipelineContext } : {}),
  });

  const savedSession = existingSession
    ? await prisma.chatSession.update({
        where: { id: existingSession.id },
        data: { turnCount: chat.turn_number },
      })
    : await prisma.chatSession.create({
        data: {
          userId,
          externalSessionId,
          title: buildChatTitle(message),
          turnCount: chat.turn_number,
        },
      });

  return {
    session: {
      id: savedSession.id,
      title: savedSession.title,
      turnCount: savedSession.turnCount,
      updatedAt: savedSession.updatedAt.toISOString(),
    },
    chat,
  };
}

export async function deleteUserChatSession(
  userId: string,
  sessionId: string
): Promise<void> {
  const existing = await prisma.chatSession.findFirst({
    where: { id: sessionId, userId },
    select: { id: true, externalSessionId: true },
  });

  if (!existing) {
    throw new ServiceError(404, "Chat session not found.", "NOT_FOUND");
  }

  await clearChatSession(existing.externalSessionId);
  await prisma.chatSession.delete({
    where: { id: existing.id },
  });
}
