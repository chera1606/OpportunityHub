import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { sanitizeReturnTo } from "@/lib/auth/auth-validation";
import { createAuthSession } from "@/lib/auth/session";
import type { SocialProviderId } from "@/lib/auth/social-providers";
import { ServiceError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { decryptToken, encryptToken } from "@/lib/security/token-crypto";
import { DEFAULT_BUILTIN_SOURCES } from "@/lib/services/source-service";

export const SOCIAL_OAUTH_STATE_COOKIE = "oh_social_oauth_state";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export class OAuthFlowError extends Error {
  public readonly code:
    | "cancelled"
    | "unverified_email"
    | "account_exists_link"
    | "unknown";

  constructor(
    code: "cancelled" | "unverified_email" | "account_exists_link" | "unknown",
    message?: string
  ) {
    super(message || code);
    this.name = "OAuthFlowError";
    this.code = code;
  }
}

interface SocialOAuthStatePayload {
  provider: SocialProviderId;
  state: string;
  codeVerifier: string;
  returnTo: string;
  expiresAt: number;
}

export function parseSocialProvider(raw: string): SocialProviderId {
  const normalized = (raw || "").trim().toLowerCase();
  if (normalized === "google" || normalized === "github") {
    return normalized;
  }
  throw new ServiceError(404, "Unsupported OAuth provider.", "UNSUPPORTED_PROVIDER");
}

function getProviderCredentials(provider: SocialProviderId, origin: string) {
  if (provider === "github") {
    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
    const redirectUri =
      process.env.GITHUB_REDIRECT_URI?.trim() ||
      `${origin}/api/auth/oauth/github/callback`;
    if (!clientId || !clientSecret) {
      throw new ServiceError(
        503,
        "GitHub OAuth is not configured. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.",
        "OAUTH_NOT_CONFIGURED"
      );
    }
    return { clientId, clientSecret, redirectUri };
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri =
    process.env.GOOGLE_AUTH_REDIRECT_URI?.trim() ||
    `${origin}/api/auth/oauth/google/callback`;
  if (!clientId || !clientSecret) {
    throw new ServiceError(
      503,
      "Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.",
      "OAUTH_NOT_CONFIGURED"
    );
  }
  return { clientId, clientSecret, redirectUri };
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export function createSocialAuthorizationSession(
  provider: SocialProviderId,
  origin: string,
  rawReturnTo?: string | null
): {
  authUrl: string;
  cookieValue: string;
  expiresAt: Date;
} {
  const creds = getProviderCredentials(provider, origin);
  const state = randomBytes(24).toString("hex");
  const codeVerifier = randomBytes(32).toString("base64url");
  const returnTo = sanitizeReturnTo(rawReturnTo);
  const expiresAtMs = Date.now() + OAUTH_STATE_TTL_MS;

  const payload: SocialOAuthStatePayload = {
    provider,
    state,
    codeVerifier,
    returnTo,
    expiresAt: expiresAtMs,
  };
  const cookieValue = encryptToken(JSON.stringify(payload));

  if (provider === "github") {
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", creds.clientId);
    url.searchParams.set("redirect_uri", creds.redirectUri);
    url.searchParams.set("scope", "read:user user:email");
    url.searchParams.set("state", state);
    return {
      authUrl: url.toString(),
      cookieValue,
      expiresAt: new Date(expiresAtMs),
    };
  }

  const challenge = createHash("sha256")
    .update(codeVerifier, "utf8")
    .digest("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", creds.clientId);
  url.searchParams.set("redirect_uri", creds.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return {
    authUrl: url.toString(),
    cookieValue,
    expiresAt: new Date(expiresAtMs),
  };
}

export interface SocialUserIdentity {
  email: string;
  name: string;
  githubUrl?: string;
}

async function fetchGitHubIdentity(
  code: string,
  creds: { clientId: string; clientSecret: string; redirectUri: string }
): Promise<SocialUserIdentity> {
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code,
      redirect_uri: creds.redirectUri,
    }).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
  };
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new OAuthFlowError("unknown", "GitHub token exchange failed.");
  }

  const headers = {
    Authorization: `Bearer ${tokenJson.access_token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "OpportunityHub/1.0",
  };

  const [userRes, emailsRes] = await Promise.all([
    fetch("https://api.github.com/user", {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    }),
    fetch("https://api.github.com/user/emails", {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    }),
  ]);

  const userJson = (await userRes.json().catch(() => ({}))) as {
    login?: string;
    name?: string;
    html_url?: string;
  };
  const emailsJson = (await emailsRes.json().catch(() => [])) as Array<{
    email?: string;
    primary?: boolean;
    verified?: boolean;
  }>;

  const verifiedList = Array.isArray(emailsJson)
    ? emailsJson.filter((e) => e.verified && typeof e.email === "string")
    : [];
  const chosen = verifiedList.find((e) => e.primary) ?? verifiedList[0];
  if (!chosen?.email) {
    throw new OAuthFlowError("unverified_email");
  }

  return {
    email: chosen.email.trim().toLowerCase(),
    name: (userJson.name || userJson.login || chosen.email.split("@")[0]).trim(),
    githubUrl: userJson.html_url || undefined,
  };
}

async function fetchGoogleIdentity(
  code: string,
  codeVerifier: string,
  creds: { clientId: string; clientSecret: string; redirectUri: string }
): Promise<SocialUserIdentity> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: creds.redirectUri,
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    }).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
  };
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new OAuthFlowError("unknown", "Google token exchange failed.");
  }

  const infoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const infoJson = (await infoRes.json().catch(() => ({}))) as {
    email?: string;
    verified_email?: boolean;
    name?: string;
  };
  if (!infoRes.ok || !infoJson.email || !infoJson.verified_email) {
    throw new OAuthFlowError("unverified_email");
  }

  return {
    email: infoJson.email.trim().toLowerCase(),
    name: (infoJson.name || infoJson.email.split("@")[0]).trim(),
  };
}

export async function completeSocialOAuthCallback(params: {
  provider: SocialProviderId;
  origin: string;
  code: string;
  state: string;
  encodedStateCookie: string | undefined;
}): Promise<{
  token: string;
  expiresAt: Date;
  returnTo: string;
}> {
  if (!params.encodedStateCookie) {
    throw new OAuthFlowError("unknown", "Missing OAuth state cookie.");
  }

  let parsedState: SocialOAuthStatePayload;
  try {
    parsedState = JSON.parse(
      decryptToken(params.encodedStateCookie)
    ) as SocialOAuthStatePayload;
  } catch {
    throw new OAuthFlowError("unknown", "Invalid OAuth state cookie.");
  }

  if (
    parsedState.provider !== params.provider ||
    parsedState.expiresAt < Date.now() ||
    !safeEqual(parsedState.state, params.state)
  ) {
    throw new OAuthFlowError("unknown", "Expired or mismatched OAuth state.");
  }

  const creds = getProviderCredentials(params.provider, params.origin);
  const identity =
    params.provider === "github"
      ? await fetchGitHubIdentity(params.code, creds)
      : await fetchGoogleIdentity(params.code, parsedState.codeVerifier, creds);

  const existingUser = await prisma.user.findUnique({
    where: { email: identity.email },
    select: { id: true, passwordHash: true },
  });

  let userId: string;
  const isNewUser = !existingUser;
  if (existingUser) {
    if (!existingUser.passwordHash.startsWith("oauth:")) {
      throw new OAuthFlowError("account_exists_link");
    }
    userId = existingUser.id;
    if (identity.githubUrl) {
      await prisma.candidateProfile
        .updateMany({
          where: { userId, githubUrl: null },
          data: { githubUrl: identity.githubUrl },
        })
        .catch(() => {});
    }
  } else {
    const created = await prisma.user.create({
      data: {
        email: identity.email,
        passwordHash: `oauth:${params.provider}`,
        name: identity.name,
        profile: {
          create: {
            ...(identity.githubUrl ? { githubUrl: identity.githubUrl } : {}),
          },
        },
        jobSources: {
          create: DEFAULT_BUILTIN_SOURCES.map((seed) => ({
            key: seed.key,
            name: seed.name,
            kind: seed.kind,
            url: seed.url,
            enabled: true,
          })),
        },
      },
      select: { id: true },
    });
    userId = created.id;
  }

  const session = await createAuthSession(userId, "web");
  const safeTarget = sanitizeReturnTo(parsedState.returnTo);
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    returnTo: isNewUser && safeTarget === "/dashboard" ? "/welcome" : safeTarget,
  };
}
