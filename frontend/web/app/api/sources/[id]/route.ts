import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import {
  deleteCustomSourceForUser,
  toggleSourceForUser,
} from "@/lib/services/source-service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const body = await readJsonBody<{ enabled?: unknown }>(request);
    const source = await toggleSourceForUser(
      session.user.id,
      id,
      body.enabled
    );
    return NextResponse.json({ source });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    await deleteCustomSourceForUser(session.user.id, id);
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return errorResponse(error);
  }
}
