import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import {
  analyzeForUser,
  type AnalyzeOpportunityInput,
} from "@/lib/services/opportunity-service";

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const body = await readJsonBody<AnalyzeOpportunityInput>(request);
    const analysis = await analyzeForUser(session.user.id, body);
    return NextResponse.json({ analysis });
  } catch (error) {
    return errorResponse(error);
  }
}
