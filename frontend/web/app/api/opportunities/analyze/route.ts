import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import {
  analyzeForUser,
  type AnalyzeOpportunityInput,
} from "@/lib/services/opportunity-service";

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "standard", "analyze");
    const body = await readJsonBody<AnalyzeOpportunityInput>(request);
    const analysis = await analyzeForUser(session.user.id, body);
    return NextResponse.json({ analysis });
  } catch (error) {
    return errorResponse(error);
  }
}
