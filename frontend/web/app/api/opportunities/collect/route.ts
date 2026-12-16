import { NextResponse } from "next/server";
import { errorResponse, readOptionalJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import {
  collectForUser,
  getCatalogRefreshStatus,
} from "@/lib/services/opportunity-service";

interface CollectBody {
  limitPerSource?: number;
  rssFeeds?: string[];
}

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    return NextResponse.json({ catalog_meta: getCatalogRefreshStatus() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "heavy", "collect");
    const body = await readOptionalJsonBody<CollectBody>(request, {});
    const report = await collectForUser(
      session.user.id,
      body.limitPerSource ?? 3,
      Array.isArray(body.rssFeeds) ? body.rssFeeds : []
    );
    return NextResponse.json({
      report,
      catalog_meta: getCatalogRefreshStatus(),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
