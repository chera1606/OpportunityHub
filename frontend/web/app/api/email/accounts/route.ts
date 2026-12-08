import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import {
  isGmailOAuthConfigured,
  listEmailAccountsForUser,
} from "@/lib/services/email-account-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const accounts = await listEmailAccountsForUser(session.user.id);
    return NextResponse.json({
      accounts,
      providers: {
        gmail: {
          configured: isGmailOAuthConfigured(),
        },
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
