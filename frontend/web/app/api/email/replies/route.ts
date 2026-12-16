import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import {
  ingestEmailReplyForUser,
  listEmailRepliesForUser,
  type IngestEmailReplyInput,
} from "@/lib/services/email-reply-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const params = new URL(request.url).searchParams;
    const unreadOnly = params.get("unreadOnly") === "true";
    const savedOpportunityId = params.get("savedOpportunityId") || undefined;
    const rawLimit = params.get("limit");
    const rawOffset = params.get("offset");
    const limit = rawLimit ? Number.parseInt(rawLimit, 10) : undefined;
    const offset = rawOffset ? Number.parseInt(rawOffset, 10) : undefined;

    const data = await listEmailRepliesForUser(session.user.id, {
      unreadOnly,
      savedOpportunityId,
      limit: Number.isFinite(limit) ? limit : undefined,
      offset: Number.isFinite(offset) ? offset : undefined,
    });
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "standard", "email_replies");
    const body = await readJsonBody<IngestEmailReplyInput>(request);
    const reply = await ingestEmailReplyForUser(session.user.id, body);
    return NextResponse.json({ reply }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
