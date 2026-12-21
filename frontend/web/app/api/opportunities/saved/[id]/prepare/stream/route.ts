import { errorResponse, readOptionalJsonBody, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import { createSseProxyResponse } from "@/lib/sse-proxy";
import {
  prepareSavedOpportunityStream,
  type PrepareSavedOpportunityInput,
} from "@/lib/services/opportunity-service";
import type { ApplicationPrepPack } from "@/lib/types/ai";

export const maxDuration = 60;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "standard", "prepare");
    const { id } = await context.params;
    const body = await readOptionalJsonBody<PrepareSavedOpportunityInput>(
      request,
      {}
    );
    const { upstream, finalizeOnDone } = await prepareSavedOpportunityStream(
      session.user.id,
      id,
      body,
      request.signal
    );

    return createSseProxyResponse({
      upstream,
      onDone: (doneEv) =>
        finalizeOnDone(doneEv.summary as unknown as ApplicationPrepPack | undefined),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

