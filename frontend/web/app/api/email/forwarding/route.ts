import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import { getOrCreateForwardingAddress } from "@/lib/services/email-reply-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const forwarding = await getOrCreateForwardingAddress(session.user.id);
    return NextResponse.json(forwarding);
  } catch (error) {
    return errorResponse(error);
  }
}
