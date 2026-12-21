import { NextRequest, NextResponse } from "next/server";
import { shouldUseSecureCookie } from "@/lib/auth/cookies";
import {
  createSocialAuthorizationSession,
  parseSocialProvider,
  SOCIAL_OAUTH_STATE_COOKIE,
} from "@/lib/auth/oauth-service";
import { errorResponse } from "@/lib/http";

type RouteContext = {
  params: Promise<{ provider: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { provider: rawProvider } = await context.params;
    const provider = parseSocialProvider(rawProvider);
    const returnTo = request.nextUrl.searchParams.get("returnTo");
    const origin = request.nextUrl.origin;

    const { authUrl, cookieValue, expiresAt } = createSocialAuthorizationSession(
      provider,
      origin,
      returnTo
    );

    const response = NextResponse.redirect(authUrl);
    response.cookies.set(SOCIAL_OAUTH_STATE_COOKIE, cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(request),
      path: "/",
      expires: expiresAt,
    });
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
