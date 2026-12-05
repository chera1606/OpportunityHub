import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import {
  deleteDocumentForUser,
  getDocumentForUser,
} from "@/lib/services/document-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const document = await getDocumentForUser(session.user.id, id);
    return NextResponse.json({ document });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    await deleteDocumentForUser(session.user.id, id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
