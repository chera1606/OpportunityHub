import { ServiceError, errorResponse, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import { createSseProxyResponse } from "@/lib/sse-proxy";
import { prepareDocumentStreamForUser } from "@/lib/services/document-service";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "heavy", "documents");
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      throw new ServiceError(
        400,
        "Request must be multipart/form-data with a 'file' field.",
        "VALIDATION_ERROR"
      );
    }

    const formData = await request.formData();
    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      throw new ServiceError(400, "Uploaded 'file' is required.", "VALIDATION_ERROR");
    }

    const kindEntry = formData.get("documentKind");
    const forceEntry = formData.get("forceReprocess");
    const arrayBuffer = await fileEntry.arrayBuffer();

    const { upstream, finalizeOnDone, cleanupOnError } =
      await prepareDocumentStreamForUser(
        session.user.id,
        {
          buffer: new Uint8Array(arrayBuffer),
          filename: fileEntry.name || "document.pdf",
          documentKind: typeof kindEntry === "string" ? kindEntry : "cv",
          forceReprocess: forceEntry === "true",
        },
        request.signal
      );

    return createSseProxyResponse({
      upstream,
      onDone: (doneEv) =>
        finalizeOnDone(doneEv.summary as Record<string, unknown> | undefined),
      onError: cleanupOnError,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

