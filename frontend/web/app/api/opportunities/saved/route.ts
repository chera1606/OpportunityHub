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
    const params = new URL(request.url).searchParams;
    const status = params.get("status");
    const rawLimit = params.get("limit");
    const rawOffset = params.get("offset");
    const limit = rawLimit ? Number.parseInt(rawLimit, 10) : undefined;
    const offset = rawOffset ? Number.parseInt(rawOffset, 10) : undefined;
    const items = await listSavedOpportunities(session.user.id, status, {
      limit: Number.isFinite(limit) ? limit : undefined,
      offset: Number.isFinite(offset) ? offset : undefined,
    });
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
