import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import {
  reviewProfileEvidence,
  type ReviewEvidenceInput,
} from "@/lib/services/document-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const body = await readJsonBody<ReviewEvidenceInput>(request);
    const result = await reviewProfileEvidence(session.user.id, id, body);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
