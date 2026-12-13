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

  async fetchRecentMessages(
    accessToken: string,
    options?: { maxResults?: number; query?: string }
  ): Promise<
    Array<{
      externalMessageId: string;
      sender: string;
      subject: string;
      rawBody: string;
      receivedAt: string | null;
    }>
  > {
    const maxResults = Math.min(Math.max(options?.maxResults ?? 10, 1), 25);
    const query = options?.query?.trim() || "in:inbox newer_than:14d";
    const listUrl = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
    listUrl.searchParams.set("maxResults", String(maxResults));
    listUrl.searchParams.set("q", query);

    const headers = { Authorization: `Bearer ${accessToken}` };
    const listRes = await fetch(listUrl.toString(), {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!listRes.ok) {
      throw new ServiceError(
        listRes.status === 401 ? 401 : 502,
        `Failed to list Gmail messages (${listRes.status}).`,
        "GMAIL_LIST_FAILED"
      );
    }

    const listData = (await listRes.json()) as {
      messages?: Array<{ id?: string }>;
    };
    const messageIds = (listData.messages ?? [])
      .map((m) => m.id)
      .filter((id): id is string => Boolean(id));

    const results: Array<{
      externalMessageId: string;
      sender: string;
      subject: string;
      rawBody: string;
      receivedAt: string | null;
    }> = [];

    for (const msgId of messageIds) {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(msgId)}?format=full`,
        {
          headers,
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        }
      );
      if (!msgRes.ok) continue;

      const msgJson = (await msgRes.json()) as {
        id?: string;
        snippet?: string;
        internalDate?: string;
        payload?: GmailMessagePart;
      };
      const payloadHeaders = msgJson.payload?.headers ?? [];
      const getHeader = (name: string) =>
        payloadHeaders.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? "";

      const sender = getHeader("From");
      const subject = getHeader("Subject");
      const bodyText = extractPlainTextFromGmailPayload(msgJson.payload) || msgJson.snippet || "";
      const internalMs = msgJson.internalDate ? Number(msgJson.internalDate) : Number.NaN;
      const receivedAt = Number.isFinite(internalMs) ? new Date(internalMs).toISOString() : null;

      if (subject.trim() || bodyText.trim()) {
        results.push({
          externalMessageId: msgJson.id ?? msgId,
          sender,
          subject,
          rawBody: bodyText.slice(0, 15000),
          receivedAt,
        });
      }
    }

    return results;
  }
}

interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string };
  headers?: Array<{ name?: string; value?: string }>;
  parts?: GmailMessagePart[];
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized, "base64").toString("utf8");
}

function extractPlainTextFromGmailPayload(part?: GmailMessagePart): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) {
    return decodeBase64Url(part.body.data).trim();
  }
  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      const text = extractPlainTextFromGmailPayload(child);
      if (text) return text;
    }
  }
  if (part.body?.data) {
    return decodeBase64Url(part.body.data).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }
  return "";
}

export const defaultGmailProvider = new GmailEmailProvider();
