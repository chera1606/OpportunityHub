import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import { refreshEmailAccountToken } from "@/lib/services/email-account-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const account = await refreshEmailAccountToken(id, session.user.id);
    return NextResponse.json({ account });
  } catch (error) {
    return errorResponse(error);
  }
}
