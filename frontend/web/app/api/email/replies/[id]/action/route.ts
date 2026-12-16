import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import {
  reviewEmailReplyAction,
  type ReviewEmailReplyInput,
} from "@/lib/services/email-reply-service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const body = await readJsonBody<ReviewEmailReplyInput>(request);
    const reply = await reviewEmailReplyAction(session.user.id, id, body);
    return NextResponse.json({ reply });
  } catch (error) {
    return errorResponse(error);
  }
}
