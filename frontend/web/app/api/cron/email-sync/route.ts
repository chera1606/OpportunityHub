import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/http";
import {
  syncAllConnectedGmailAccounts,
  verifyCronSecret,
} from "@/lib/services/email-reply-service";

export async function POST(request: Request) {
  try {
    verifyCronSecret(request.headers.get("x-cron-secret"));
    const result = await syncAllConnectedGmailAccounts();
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
