import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import {
  listSavedOpportunities,
  saveOpportunityForUser,
  type SaveOpportunityInput,
} from "@/lib/services/opportunity-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const status = new URL(request.url).searchParams.get("status");
    const items = await listSavedOpportunities(session.user.id, status);
    return NextResponse.json({ items });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const body = await readJsonBody<SaveOpportunityInput>(request);
    const item = await saveOpportunityForUser(session.user.id, body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
