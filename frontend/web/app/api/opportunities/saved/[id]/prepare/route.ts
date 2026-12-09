import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import {
  prepareSavedOpportunity,
  type PrepareSavedOpportunityInput,
} from "@/lib/services/opportunity-service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "standard", "prepare");
    const { id } = await context.params;
    const body = await readJsonBody<PrepareSavedOpportunityInput>(request);
    const item = await prepareSavedOpportunity(session.user.id, id, body);
    return NextResponse.json({ item });
  } catch (error) {
    return errorResponse(error);
  }
}
