import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { clearChatSession, sendChatTurn } from "@/lib/ai-client";
import { ServiceError } from "@/lib/http";
import {
  getProfileForUser,
  toFastApiCandidatePayload,
} from "@/lib/services/profile-service";
import type { ChatResponsePayload } from "@/lib/types/ai";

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
  const externalSessionId = existingSession?.externalSessionId ?? randomUUID();

  const chat = await sendChatTurn({
    session_id: externalSessionId,
    message,
    candidate,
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
