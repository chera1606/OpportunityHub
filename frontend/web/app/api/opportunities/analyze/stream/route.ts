import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import { createSseProxyResponse } from "@/lib/sse-proxy";
import {
  prepareAnalyzeStreamForUser,
  type AnalyzeOpportunityInput,
} from "@/lib/services/opportunity-service";
import type { UrlAnalysisResponse } from "@/lib/types/ai";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "standard", "analyze");
    const body = await readJsonBody<AnalyzeOpportunityInput>(request);
    const { upstream, finalizeOnDone } = await prepareAnalyzeStreamForUser(
      session.user.id,
      body,
      request.signal
    );

    return createSseProxyResponse({
      upstream,
      onDone: (doneEv) =>
        finalizeOnDone(doneEv.summary as UrlAnalysisResponse | undefined),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

