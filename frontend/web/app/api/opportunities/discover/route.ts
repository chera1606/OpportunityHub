import { NextResponse } from "next/server";
import { errorResponse, readOptionalJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import { discoverForUser } from "@/lib/services/opportunity-service";

interface DiscoverBody {
  topK?: number;
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "heavy", "discover");
    const body = await readOptionalJsonBody<DiscoverBody>(request, {});
    const result = await discoverForUser(session.user.id, body.topK ?? 5);
    return NextResponse.json({ result });
  } catch (error) {
    return errorResponse(error);
  }
}
