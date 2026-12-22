import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import { bulkReviewProfileEvidence } from "@/lib/services/document-service";

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const body = await readJsonBody<{ ids: string[]; action: "confirm" | "reject" }>(
      request
    );
    const result = await bulkReviewProfileEvidence(session.user.id, body);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
