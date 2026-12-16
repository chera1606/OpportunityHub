import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import {
  createGmailAuthorizationSession,
  GMAIL_OAUTH_STATE_COOKIE,
} from "@/lib/services/email-account-service";

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const { authUrl, cookieValue, expiresAt } = createGmailAuthorizationSession(
      session.user.id,
      session.user.email
    );

    const response = NextResponse.json({ authUrl });
    response.cookies.set(GMAIL_OAUTH_STATE_COOKIE, cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresAt,
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
