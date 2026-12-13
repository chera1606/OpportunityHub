import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import { getApplicationTimelineAndNudges } from "@/lib/services/email-reply-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const rawDays = new URL(request.url).searchParams.get("staleDays");
    const parsedDays = rawDays ? Number.parseInt(rawDays, 10) : 7;
    const staleDays =
      Number.isFinite(parsedDays) && parsedDays >= 1 && parsedDays <= 90
        ? parsedDays
        : 7;

    const data = await getApplicationTimelineAndNudges(session.user.id, staleDays);
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}
