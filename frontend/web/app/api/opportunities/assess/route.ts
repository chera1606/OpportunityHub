import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import { assessIndexedOpportunityForUser } from "@/lib/services/opportunity-service";
import type { OpportunitySchema } from "@/lib/types/ai";

interface AssessBody {
  opportunity?: OpportunitySchema;
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "standard", "assess");
    const body = await readJsonBody<AssessBody>(request);
    if (!body?.opportunity || typeof body.opportunity !== "object") {
      return NextResponse.json(
        { error: "opportunity payload is required." },
        { status: 400 }
      );
    }
    const assessment = await assessIndexedOpportunityForUser(
      session.user.id,
      body.opportunity
    );
    return NextResponse.json({ assessment });
  } catch (error) {
    return errorResponse(error);
  }
}
