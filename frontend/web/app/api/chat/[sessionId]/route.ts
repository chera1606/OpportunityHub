import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import {
  deleteUserChatSession,
  getUserChatSessionMessages,
} from "@/lib/services/chat-service";

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    const { sessionId } = await context.params;
    const data = await getUserChatSessionMessages(session.user.id, sessionId);
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    const { sessionId } = await context.params;
    await deleteUserChatSession(session.user.id, sessionId);
    return NextResponse.json({ deleted: true, sessionId });
  } catch (error) {
    return errorResponse(error);
  }
}
