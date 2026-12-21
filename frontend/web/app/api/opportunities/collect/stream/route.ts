import { errorResponse, readOptionalJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import { createSseProxyResponse } from "@/lib/sse-proxy";
import { prepareCollectStreamForUser } from "@/lib/services/opportunity-service";
import type { CollectionReport } from "@/lib/types/ai";

export const maxDuration = 60;

interface CollectBody {
  limitPerSource?: number;
  rssFeeds?: string[];
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "heavy", "collect");
    const body = await readOptionalJsonBody<CollectBody>(request, {});
    const { upstream, finalizeOnDone } = await prepareCollectStreamForUser(
      session.user.id,
      body.limitPerSource ?? 3,
      Array.isArray(body.rssFeeds) ? body.rssFeeds : [],
      request.signal
    );

    return createSseProxyResponse({
      upstream,
      onDone: (doneEv) =>
        finalizeOnDone(doneEv.summary as CollectionReport | undefined),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

