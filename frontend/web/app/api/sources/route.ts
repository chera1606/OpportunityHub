import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import {
  addCustomSourceForUser,
  listSourcesForUser,
  type CreateCustomSourceInput,
} from "@/lib/services/source-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const sources = await listSourcesForUser(session.user.id);
    return NextResponse.json({ sources });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const body = await readJsonBody<CreateCustomSourceInput>(request);
    const source = await addCustomSourceForUser(session.user.id, body);
    return NextResponse.json({ source }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
