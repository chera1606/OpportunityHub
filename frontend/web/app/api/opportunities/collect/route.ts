import { NextResponse } from "next/server";
import { errorResponse, readOptionalJsonBody, requireAuth } from "@/lib/http";
import { collectForUser } from "@/lib/services/opportunity-service";

interface CollectBody {
  limitPerSource?: number;
  rssFeeds?: string[];
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const body = await readOptionalJsonBody<CollectBody>(request, {});
    const report = await collectForUser(
      session.user.id,
      body.limitPerSource ?? 3,
      Array.isArray(body.rssFeeds) ? body.rssFeeds : []
    );
    return NextResponse.json({ report });
  } catch (error) {
    return errorResponse(error);
  }
}
