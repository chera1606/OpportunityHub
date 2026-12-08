import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import {
  deleteSavedOpportunity,
  getSavedOpportunity,
  updateSavedOpportunity,
  type UpdateSavedOpportunityInput,
} from "@/lib/services/opportunity-service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const item = await getSavedOpportunity(session.user.id, id);
    return NextResponse.json({ item });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const body = await readJsonBody<UpdateSavedOpportunityInput>(request);
    const item = await updateSavedOpportunity(session.user.id, id, body);
    return NextResponse.json({ item });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    await deleteSavedOpportunity(session.user.id, id);
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return errorResponse(error);
  }
}
