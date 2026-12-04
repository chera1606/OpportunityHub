import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import { listIndexedFeed } from "@/lib/services/opportunity-service";

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const data = await listIndexedFeed();
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}
