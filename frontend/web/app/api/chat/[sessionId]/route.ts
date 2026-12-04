import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import { deleteUserChatSession } from "@/lib/services/chat-service";

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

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
