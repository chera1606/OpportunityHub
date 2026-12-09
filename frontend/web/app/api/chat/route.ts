import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import {
  listChatSessions,
  sendUserChatTurn,
  type SendChatInput,
} from "@/lib/services/chat-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const sessions = await listChatSessions(session.user.id);
    return NextResponse.json({ sessions });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "standard", "chat");
    const body = await readJsonBody<SendChatInput>(request);
    const result = await sendUserChatTurn(session.user.id, body);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
