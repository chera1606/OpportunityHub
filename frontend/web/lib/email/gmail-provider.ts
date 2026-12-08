import { ServiceError } from "@/lib/http";
import type {
  EmailProviderClient,
  EmailProviderProfile,
  OAuthTokenSet,
} from "@/lib/email/types";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke";
const GOOGLE_USERINFO_ENDPOINT = "https://www.googleapis.com/oauth2/v2/userinfo";
const GMAIL_PROFILE_ENDPOINT = "https://gmail.googleapis.com/gmail/v1/users/me/profile";

export const GMAIL_REQUIRED_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
] as const;

export interface GmailOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function getGmailOAuthConfig(): GmailOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();

  if (!clientId || !clientSecret || !redirectUri) {
    return null;
  }

  return { clientId, clientSecret, redirectUri };
}

function requireGmailConfig(): GmailOAuthConfig {
  const config = getGmailOAuthConfig();
  if (!config) {
    throw new ServiceError(
      503,
      "Google OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.",
      "GMAIL_OAUTH_NOT_CONFIGURED"
    );
  }
  return config;
}

interface GoogleTokenApiResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

interface GoogleUserInfoResponse {
  id?: string;
  email?: string;
}

interface GmailProfileResponse {
  emailAddress?: string;
  historyId?: string;
}

export class GmailEmailProvider implements EmailProviderClient {
  public readonly provider = "gmail" as const;

  isConfigured(): boolean {
    return getGmailOAuthConfig() !== null;
  }

  buildAuthorizationUrl(params: {
    state: string;
    codeChallenge?: string;
    loginHint?: string;
  }): string {
    const config = requireGmailConfig();
    const url = new URL(GOOGLE_AUTH_ENDPOINT);
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("redirect_uri", config.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", GMAIL_REQUIRED_SCOPES.join(" "));
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("state", params.state);

    if (params.codeChallenge) {
      url.searchParams.set("code_challenge", params.codeChallenge);
      url.searchParams.set("code_challenge_method", "S256");
    }
    if (params.loginHint) {
      url.searchParams.set("login_hint", params.loginHint);
    }

    return url.toString();
  }

  async exchangeCodeForTokens(params: {
    code: string;
    codeVerifier?: string;
  }): Promise<OAuthTokenSet> {
    const config = requireGmailConfig();
    const body = new URLSearchParams({
      code: params.code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    });
    if (params.codeVerifier) {
      body.set("code_verifier", params.codeVerifier);
    }

    const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => ({}))) as GoogleTokenApiResponse;
    if (!response.ok || !payload.access_token) {
      throw new ServiceError(
        400,
        payload.error_description ?? "Failed to exchange Google OAuth code.",
        "GMAIL_TOKEN_EXCHANGE_FAILED"
      );
    }

    return {
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token,
      expiresInSeconds: payload.expires_in,
      scope: payload.scope,
      tokenType: payload.token_type,
    };
  }

  async refreshAccessToken(refreshToken: string): Promise<OAuthTokenSet> {
    const config = requireGmailConfig();
    const body = new URLSearchParams({
      refresh_token: refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
    });

    const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => ({}))) as GoogleTokenApiResponse;
    if (!response.ok || !payload.access_token) {
      const code =
        payload.error === "invalid_grant"
          ? "GMAIL_TOKEN_REVOKED"
          : "GMAIL_TOKEN_REFRESH_FAILED";
      throw new ServiceError(
        401,
        payload.error_description ?? "Gmail access has expired or been revoked.",
        code
      );
    }

    return {
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token ?? refreshToken,
      expiresInSeconds: payload.expires_in,
      scope: payload.scope,
      tokenType: payload.token_type,
    };
  }

  async fetchUserProfile(accessToken: string): Promise<EmailProviderProfile> {
    const headers = { Authorization: `Bearer ${accessToken}` };

    const [userInfoRes, gmailProfileRes] = await Promise.all([
      fetch(GOOGLE_USERINFO_ENDPOINT, { headers, cache: "no-store" }),
      fetch(GMAIL_PROFILE_ENDPOINT, { headers, cache: "no-store" }),
    ]);

    const userInfo = userInfoRes.ok
      ? ((await userInfoRes.json().catch(() => ({}))) as GoogleUserInfoResponse)
      : {};
    const gmailProfile = gmailProfileRes.ok
      ? ((await gmailProfileRes.json().catch(() => ({}))) as GmailProfileResponse)
      : {};

    const emailAddress = gmailProfile.emailAddress ?? userInfo.email;
    if (!emailAddress) {
      throw new ServiceError(
        502,
        "Unable to resolve Gmail account email address.",
        "GMAIL_PROFILE_FAILED"
      );
    }

    return {
      providerAccountId: userInfo.id ?? emailAddress,
      emailAddress,
      historyId: gmailProfile.historyId ?? null,
    };
  }

  async revokeToken(token: string): Promise<void> {
    const body = new URLSearchParams({ token });
    await fetch(GOOGLE_REVOKE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    }).catch(() => undefined);
  }
}

export const defaultGmailProvider = new GmailEmailProvider();
