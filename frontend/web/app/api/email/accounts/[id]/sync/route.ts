import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import { syncGmailAccountReplies } from "@/lib/services/email-reply-service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "standard", "gmail_sync");
    const { id } = await context.params;
    const result = await syncGmailAccountReplies(id, session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
