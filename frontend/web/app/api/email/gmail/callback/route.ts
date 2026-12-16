import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/http";
import {
  completeGmailOAuthCallback,
  GMAIL_OAUTH_STATE_COOKIE,
} from "@/lib/services/email-account-service";

function buildRedirectUrl(request: NextRequest, params: Record<string, string>) {
  const url = new URL("/command-center", request.url);
  url.searchParams.set("tab", "settings");
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

export async function GET(request: NextRequest) {
  const clearStateAndRedirect = (params: Record<string, string>) => {
    const response = NextResponse.redirect(buildRedirectUrl(request, params));
    response.cookies.delete(GMAIL_OAUTH_STATE_COOKIE);
    return response;
  };

  try {
    const session = await requireAuth(request);
    const searchParams = request.nextUrl.searchParams;
    const oauthError = searchParams.get("error");

    if (oauthError) {
      return clearStateAndRedirect({
        oauth_error: oauthError,
      });
    }

    const code = searchParams.get("code");
    const state = searchParams.get("state");
    if (!code || !state) {
      return clearStateAndRedirect({
        oauth_error: "missing_code_or_state",
      });
    }

    const stateCookie = request.cookies.get(GMAIL_OAUTH_STATE_COOKIE)?.value;
    const account = await completeGmailOAuthCallback({
      userId: session.user.id,
      code,
      state,
      encodedStateCookie: stateCookie,
    });

    return clearStateAndRedirect({
      connected: account.emailAddress,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gmail connection failed.";
    return clearStateAndRedirect({
      oauth_error: message,
    });
  }
}
