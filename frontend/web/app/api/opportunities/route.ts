import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import { listIndexedFeed } from "@/lib/services/opportunity-service";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const data = await listIndexedFeed(auth.user.id);
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}
