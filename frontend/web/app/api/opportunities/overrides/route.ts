import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import {
  listActiveOverrides,
  recordEligibilityOverride,
  type RecordEligibilityOverrideInput,
} from "@/lib/services/opportunity-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const overrides = await listActiveOverrides(session.user.id);
    return NextResponse.json(overrides);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const body = await readJsonBody<RecordEligibilityOverrideInput>(request);
    const event = await recordEligibilityOverride(session.user.id, body);
    const overrides = await listActiveOverrides(session.user.id);
    return NextResponse.json({ event, ...overrides }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
