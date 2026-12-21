import { errorResponse, readOptionalJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import { createSseProxyResponse } from "@/lib/sse-proxy";
import { prepareDiscoverStreamForUser } from "@/lib/services/opportunity-service";

export const maxDuration = 60;

interface DiscoverBody {
  topK?: number;
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "heavy", "discover");
    const body = await readOptionalJsonBody<DiscoverBody>(request, {});
    const { upstream, onRecommendation, finalizeOnDone } =
      await prepareDiscoverStreamForUser(
        session.user.id,
        body.topK ?? 10,
        request.signal
      );

    return createSseProxyResponse({
      upstream,
      onEvent: (event) => {
        if (event.type === "result" && event.kind === "opportunity") {
          onRecommendation(event.data);
        }
      },
      onDone: finalizeOnDone,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

