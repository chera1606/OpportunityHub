import { NextResponse } from "next/server";
import { errorResponse, readOptionalJsonBody, requireAuth } from "@/lib/http";
import { discoverForUser } from "@/lib/services/opportunity-service";

interface DiscoverBody {
  topK?: number;
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const body = await readOptionalJsonBody<DiscoverBody>(request, {});
    const result = await discoverForUser(session.user.id, body.topK ?? 5);
    return NextResponse.json({ result });
  } catch (error) {
    return errorResponse(error);
  }
}
