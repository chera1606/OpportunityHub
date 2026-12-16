import { NextResponse } from "next/server";
import { ServiceError, errorResponse, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import {
  listDocumentsAndEvidenceForUser,
  uploadAndExtractDocumentForUser,
} from "@/lib/services/document-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const data = await listDocumentsAndEvidenceForUser(session.user.id);
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}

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
    const result = await uploadAndExtractDocumentForUser(session.user.id, {
      buffer: new Uint8Array(arrayBuffer),
      filename: fileEntry.name || "document.pdf",
      documentKind: typeof kindEntry === "string" ? kindEntry : "cv",
      forceReprocess: forceEntry === "true",
    });

    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
