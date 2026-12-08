import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import { createSseProxyResponse } from "@/lib/sse-proxy";
import { prepareUserChatStream, type SendChatInput } from "@/lib/services/chat-service";

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const body = await readJsonBody<SendChatInput>(request);
    const { upstream, onEvent, finalizeOnDone, finalizeOnError } =
      await prepareUserChatStream(
        session.user.id,
        body,
        request.signal
      );

    return createSseProxyResponse({
      upstream,
      onEvent,
      onDone: finalizeOnDone,
      onError: finalizeOnError,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

