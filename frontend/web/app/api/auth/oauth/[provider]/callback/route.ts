import { NextRequest, NextResponse } from "next/server";
import {
  completeSocialOAuthCallback,
  OAuthFlowError,
  parseSocialProvider,
  SOCIAL_OAUTH_STATE_COOKIE,
} from "@/lib/auth/oauth-service";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";

type RouteContext = {
  params: Promise<{ provider: string }>;
};

function redirectToLoginError(
  request: NextRequest,
  code: string,
  providerLabel: string
) {
  const url = new URL("/login", request.url);
  url.searchParams.set("oauth_error", code);
  url.searchParams.set("provider", providerLabel);
  const res = NextResponse.redirect(url);
  res.cookies.delete(SOCIAL_OAUTH_STATE_COOKIE);
  return res;
}

export async function GET(request: NextRequest, context: RouteContext) {
  let providerLabel = "OAuth";
  try {
    const { provider: rawProvider } = await context.params;
    const provider = parseSocialProvider(rawProvider);
    providerLabel = provider === "github" ? "GitHub" : "Google";

    const searchParams = request.nextUrl.searchParams;
    const oauthErr = searchParams.get("error");
    if (oauthErr === "access_denied") {
      return redirectToLoginError(request, "cancelled", providerLabel);
    }
    if (oauthErr) {
      return redirectToLoginError(request, "unknown", providerLabel);
    }

    const code = searchParams.get("code");
    const state = searchParams.get("state");
    if (!code || !state) {
      return redirectToLoginError(request, "unknown", providerLabel);
    }

    const result = await completeSocialOAuthCallback({
      provider,
      origin: request.nextUrl.origin,
      code,
      state,
      encodedStateCookie: request.cookies.get(SOCIAL_OAUTH_STATE_COOKIE)?.value,
    });

    const response = NextResponse.redirect(new URL(result.returnTo, request.url));
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    response.headers.set("Pragma", "no-cache");
    response.cookies.delete(SOCIAL_OAUTH_STATE_COOKIE);
    response.cookies.set(SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: result.expiresAt,
    });
    return response;
  } catch (error) {
    if (error instanceof OAuthFlowError) {
      return redirectToLoginError(request, error.code, providerLabel);
    }
    return redirectToLoginError(request, "unknown", providerLabel);
  }
}
