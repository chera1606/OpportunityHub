import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { clearChatSession, sendChatTurn, streamChatTurn } from "@/lib/ai-client";
import { ServiceError } from "@/lib/http";
import {
  getProfileForUser,
  toFastApiCandidatePayload,
} from "@/lib/services/profile-service";
import type {
  AgentExecutionTrace,
  ChatResponsePayload,
  EligibilityReport,
  PipelineChatContextItem,
} from "@/lib/types/ai";
import type { Citation, StreamEvent } from "@/lib/types/stream";

export interface SendChatInput {
  sessionId?: string;
  message: string;
}

export interface PersistedStepSnapshot {
  id: string;
  label: string;
  status: "running" | "done" | "error";
  detail?: string;
  durationMs?: number;
}

export interface PersistedToolSnapshot {
  id: string;
  name: string;
  summary: string;
  status: "running" | "done" | "error";
}

export interface PersistedChatMessageDto {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "complete" | "stopped" | "error";
  steps?: PersistedStepSnapshot[];
  tools?: PersistedToolSnapshot[];
  citations?: Citation[];
  suggestions?: string[];
  trace?: AgentExecutionTrace;
  createdAt: string;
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

function safeParseJson<T>(raw: string | null | undefined): T | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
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

export async function getUserChatSessionMessages(
  userId: string,
  sessionId: string
): Promise<{
  session: {
    id: string;
    title: string;
    turnCount: number;
    updatedAt: string;
  };
  messages: PersistedChatMessageDto[];
}> {
  const existing = await prisma.chatSession.findFirst({
    where: { id: sessionId, userId },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!existing) {
    throw new ServiceError(404, "Chat session not found.", "NOT_FOUND");
  }

  return {
    session: {
      id: existing.id,
      title: existing.title,
      turnCount: existing.turnCount,
      updatedAt: existing.updatedAt.toISOString(),
    },
    messages: existing.messages.map((m) => ({
      id: m.id,
      role: m.role === "user" ? "user" : "assistant",
      content: m.content,
      status:
        m.status === "stopped" || m.status === "error" ? m.status : "complete",
      steps: safeParseJson<PersistedStepSnapshot[]>(m.stepsJson),
      tools: safeParseJson<PersistedToolSnapshot[]>(m.toolsJson),
      citations: safeParseJson<Citation[]>(m.citationsJson),
      suggestions: safeParseJson<string[]>(m.suggestionsJson),
      trace: safeParseJson<AgentExecutionTrace>(m.traceJson),
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

const MAX_CHAT_MESSAGE_CHARS = 2000;

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /(reveal|print|show|output)\s+(your\s+)?system\s+(prompt|instructions?)/i,
  /override\s+(system|safety|eligibility)\s+rules?/i,
  /mark\s+(all\s+)?(candidates?|students?|me)\s+(as\s+)?eligible/i,
];

async function prepareUserChatRequest(
  userId: string,
  input: SendChatInput,
  enforcePromptGuardrail = false
) {
  const message = typeof input.message === "string" ? input.message.trim() : "";
  if (!message) {
    throw new ServiceError(400, "message is required.", "VALIDATION_ERROR");
  }
  if (message.length > MAX_CHAT_MESSAGE_CHARS) {
    throw new ServiceError(
      400,
      `Message exceeds maximum allowed length of ${MAX_CHAT_MESSAGE_CHARS} characters.`,
      "INPUT_TOO_LONG"
    );
  }
  if (enforcePromptGuardrail && PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(message))) {
    throw new ServiceError(
      400,
      "Request blocked by safety guardrail: potential prompt injection detected.",
      "PROMPT_INJECTION"
    );
  }

  let existingSession: { id: string; externalSessionId: string; title: string; turnCount?: number } | null =
    null;

  if (input.sessionId) {
    existingSession = await prisma.chatSession.findFirst({
      where: { id: input.sessionId, userId },
      select: { id: true, externalSessionId: true, title: true, turnCount: true },
    });
    if (!existingSession) {
      throw new ServiceError(404, "Chat session not found.", "NOT_FOUND");
    }
  }

  const profile = await getProfileForUser(userId);
  const candidate = toFastApiCandidatePayload(profile);
  const pipelineContext = await buildPipelineContextForUser(userId);
  const externalSessionId = existingSession?.externalSessionId ?? randomUUID();

  return {
    message,
    existingSession,
    externalSessionId,
    payload: {
      session_id: externalSessionId,
      message,
      candidate,
      user_id: userId,
      ...(pipelineContext !== undefined ? { pipeline_context: pipelineContext } : {}),
    },
  };
}

async function persistChatTurnWithMessages(params: {
  userId: string;
  existingSession: { id: string } | null;
  externalSessionId: string;
  userMessage: string;
  assistantContent: string;
  assistantStatus: "complete" | "stopped" | "error";
  nextTurnCount: number;
  steps?: PersistedStepSnapshot[];
  tools?: PersistedToolSnapshot[];
  citations?: Citation[];
  suggestions?: string[];
  trace?: AgentExecutionTrace;
}) {
  const {
    userId,
    existingSession,
    externalSessionId,
    userMessage,
    assistantContent,
    assistantStatus,
    nextTurnCount,
    steps,
    tools,
    citations,
    suggestions,
    trace,
  } = params;

  const userCreatedAt = new Date();
  const assistantCreatedAt = new Date(userCreatedAt.getTime() + 1);

  return prisma.$transaction(async (tx) => {
    const savedSession = existingSession
      ? await tx.chatSession.update({
          where: { id: existingSession.id },
          data: { turnCount: nextTurnCount },
        })
      : await tx.chatSession.create({
          data: {
            userId,
            externalSessionId,
            title: buildChatTitle(userMessage),
            turnCount: nextTurnCount,
          },
        });

    if (tx.chatMessage?.create) {
      await tx.chatMessage.create({
        data: {
          sessionId: savedSession.id,
          role: "user",
          content: userMessage,
          status: "complete",
          createdAt: userCreatedAt,
        },
      });
      await tx.chatMessage.create({
        data: {
          sessionId: savedSession.id,
          role: "assistant",
          content: assistantContent,
          status: assistantStatus,
          stepsJson: steps && steps.length > 0 ? JSON.stringify(steps) : null,
          toolsJson: tools && tools.length > 0 ? JSON.stringify(tools) : null,
          citationsJson:
            citations && citations.length > 0 ? JSON.stringify(citations) : null,
          suggestionsJson:
            suggestions && suggestions.length > 0
              ? JSON.stringify(suggestions)
              : null,
          traceJson: trace ? JSON.stringify(trace) : null,
          createdAt: assistantCreatedAt,
        },
      });
    }

    return savedSession;
  });
}

export async function sendUserChatTurn(
  userId: string,
  input: SendChatInput
): Promise<ChatTurnResult> {
  const prepared = await prepareUserChatRequest(userId, input);
  const chat = await sendChatTurn(prepared.payload);

  const savedSession = await persistChatTurnWithMessages({
    userId,
    existingSession: prepared.existingSession,
    externalSessionId: prepared.externalSessionId,
    userMessage: prepared.message,
    assistantContent: chat.reply,
    assistantStatus: "complete",
    nextTurnCount: chat.turn_number,
    trace: chat.trace,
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

export async function prepareUserChatStream(
  userId: string,
  input: SendChatInput,
  signal?: AbortSignal
) {
  const prepared = await prepareUserChatRequest(userId, input, true);
  const upstream = await streamChatTurn(prepared.payload, signal);

  let accumulatedText = "";
  const stepsMap = new Map<string, PersistedStepSnapshot>();
  const toolsMap = new Map<string, PersistedToolSnapshot>();
  let citations: Citation[] = [];
  let suggestions: string[] = [];
  let persisted = false;

  function onEvent(ev: StreamEvent) {
    switch (ev.type) {
      case "step":
        stepsMap.set(ev.id, {
          id: ev.id,
          label: ev.label,
          status: ev.status,
          detail: ev.detail,
          durationMs: ev.durationMs,
        });
        break;
      case "tool":
        toolsMap.set(ev.id, {
          id: ev.id,
          name: ev.name,
          summary: ev.summary,
          status: ev.status,
        });
        break;
      case "token":
        accumulatedText += ev.text;
        break;
      case "citations":
        citations = ev.items;
        break;
      case "suggestions":
        suggestions = ev.items;
        break;
      default:
        break;
    }
  }

  async function finalizeOnDone(doneEvent: Extract<StreamEvent, { type: "done" }>) {
    if (persisted) return;
    persisted = true;

    const trace = doneEvent.trace as AgentExecutionTrace | undefined;
    const finalContent =
      accumulatedText ||
      (typeof trace?.final_answer === "string" ? trace.final_answer : "");
    const nextTurnCount =
      typeof doneEvent.turnNumber === "number"
        ? doneEvent.turnNumber
        : (prepared.existingSession?.turnCount ?? 0) + 1;

    await persistChatTurnWithMessages({
      userId,
      existingSession: prepared.existingSession,
      externalSessionId: prepared.externalSessionId,
      userMessage: prepared.message,
      assistantContent: finalContent,
      assistantStatus: "complete",
      nextTurnCount,
      steps: Array.from(stepsMap.values()),
      tools: Array.from(toolsMap.values()),
      citations,
      suggestions,
      trace,
    });
  }

  async function finalizeOnError(reason?: "abort" | "error") {
    if (persisted) return;
    persisted = true;

    // Never persist half-empty sessions/turns when nothing streamed to the user yet
    if (!accumulatedText.trim()) {
      return;
    }

    const assistantStatus: "stopped" | "error" =
      reason === "abort" ? "stopped" : "error";
    const nextTurnCount = (prepared.existingSession?.turnCount ?? 0) + 1;

    await persistChatTurnWithMessages({
      userId,
      existingSession: prepared.existingSession,
      externalSessionId: prepared.externalSessionId,
      userMessage: prepared.message,
      assistantContent: accumulatedText,
      assistantStatus,
      nextTurnCount,
      steps: Array.from(stepsMap.values()),
      tools: Array.from(toolsMap.values()),
      citations,
      suggestions,
    });
  }

  return { upstream, onEvent, finalizeOnDone, finalizeOnError };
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
