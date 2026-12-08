import { NextResponse } from "next/server";
import { errorResponse, readOptionalJsonBody, requireAuth } from "@/lib/http";
import { disconnectEmailAccount } from "@/lib/services/email-account-service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const body = await readOptionalJsonBody<{ deleteImportedData?: boolean }>(
      request,
      { deleteImportedData: true }
    );
    const result = await disconnectEmailAccount(id, session.user.id, {
      deleteImportedData: body.deleteImportedData ?? true,
    });
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
