import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { EmailAccount } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/http";
import { decryptToken, encryptToken } from "@/lib/security/token-crypto";
import {
  defaultGmailProvider,
  getGmailOAuthConfig,
} from "@/lib/email/gmail-provider";
import type {
  EmailAccountDto,
  EmailConnectionStatus,
  EmailProviderClient,
  EmailProviderId,
} from "@/lib/email/types";

export const GMAIL_OAUTH_STATE_COOKIE = "oh_gmail_oauth_state";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export interface GmailOAuthStatePayload {
  state: string;
  codeVerifier: string;
  userId: string;
  expiresAt: number;
}

function serializeEmailAccount(row: EmailAccount): EmailAccountDto {
  return {
    id: row.id,
    userId: row.userId,
    provider: row.provider as EmailProviderId,
    providerAccountId: row.providerAccountId,
    emailAddress: row.emailAddress,
    scopes: row.scopes
      .split(/\s+/)
      .map((item) => item.trim())
      .filter(Boolean),
    syncCursor: row.syncCursor,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    lastSyncError: row.lastSyncError,
    connectionStatus: row.connectionStatus as EmailConnectionStatus,
    tokenExpiresAt: row.tokenExpiresAt ? row.tokenExpiresAt.toISOString() : null,
    hasRefreshToken: Boolean(row.encryptedRefreshToken),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildPkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier, "utf8").digest("base64url");
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export function encodeOAuthStateCookie(payload: GmailOAuthStatePayload): string {
  return encryptToken(JSON.stringify(payload));
}

export function decodeOAuthStateCookie(
  rawCookie: string | null | undefined
): GmailOAuthStatePayload | null {
  if (!rawCookie) {
    return null;
  }
  try {
    const parsed = JSON.parse(decryptToken(rawCookie)) as Partial<GmailOAuthStatePayload>;
    if (
      typeof parsed.state !== "string" ||
      typeof parsed.codeVerifier !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.expiresAt !== "number"
    ) {
      return null;
    }
    return parsed as GmailOAuthStatePayload;
  } catch {
    return null;
  }
}

export function isGmailOAuthConfigured(): boolean {
  return getGmailOAuthConfig() !== null;
}

export async function listEmailAccountsForUser(
  userId: string
): Promise<EmailAccountDto[]> {
  const rows = await prisma.emailAccount.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }],
  });
  return rows.map(serializeEmailAccount);
}

export async function getEmailAccountForUser(
  accountId: string,
  userId: string
): Promise<EmailAccount> {
  const account = await prisma.emailAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!account) {
    throw new ServiceError(404, "Email account not found.", "EMAIL_ACCOUNT_NOT_FOUND");
  }
  return account;
}

export function createGmailAuthorizationSession(
  userId: string,
  loginHint?: string,
  provider: EmailProviderClient = defaultGmailProvider
): {
  authUrl: string;
  cookieValue: string;
  expiresAt: Date;
} {
  if (!provider.isConfigured()) {
    throw new ServiceError(
      503,
      "Google OAuth is not configured on this server.",
      "GMAIL_OAUTH_NOT_CONFIGURED"
    );
  }

  const state = randomBytes(24).toString("base64url");
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = buildPkceChallenge(codeVerifier);
  const expiresAtMs = Date.now() + OAUTH_STATE_TTL_MS;

  const authUrl = provider.buildAuthorizationUrl({
    state,
    codeChallenge,
    loginHint,
  });

  const cookieValue = encodeOAuthStateCookie({
    state,
    codeVerifier,
    userId,
    expiresAt: expiresAtMs,
  });

  return {
    authUrl,
    cookieValue,
    expiresAt: new Date(expiresAtMs),
  };
}

export async function completeGmailOAuthCallback(params: {
  userId: string;
  code: string;
  state: string;
  encodedStateCookie: string | null | undefined;
  provider?: EmailProviderClient;
}): Promise<EmailAccountDto> {
  const provider = params.provider ?? defaultGmailProvider;
  const savedState = decodeOAuthStateCookie(params.encodedStateCookie);

  if (!savedState) {
    throw new ServiceError(
      400,
      "Missing or invalid OAuth state session. Please restart Gmail connection.",
      "INVALID_OAUTH_STATE"
    );
  }
  if (savedState.expiresAt < Date.now()) {
    throw new ServiceError(
      400,
      "Gmail authorization session expired. Please try again.",
      "EXPIRED_OAUTH_STATE"
    );
  }
  if (savedState.userId !== params.userId) {
    throw new ServiceError(
      403,
      "OAuth state does not match the signed-in user.",
      "OAUTH_USER_MISMATCH"
    );
  }
  if (!safeEqualStrings(savedState.state, params.state)) {
    throw new ServiceError(
      400,
      "OAuth state validation failed.",
      "OAUTH_STATE_MISMATCH"
    );
  }

  const tokens = await provider.exchangeCodeForTokens({
    code: params.code,
    codeVerifier: savedState.codeVerifier,
  });

  const profile = await provider.fetchUserProfile(tokens.accessToken);
  const encryptedAccessToken = encryptToken(tokens.accessToken);
  const encryptedRefreshToken = tokens.refreshToken
    ? encryptToken(tokens.refreshToken)
    : undefined;
  const tokenExpiresAt = tokens.expiresInSeconds
    ? new Date(Date.now() + tokens.expiresInSeconds * 1000)
    : null;

  const existing = await prisma.emailAccount.findUnique({
    where: {
      userId_provider_emailAddress: {
        userId: params.userId,
        provider: provider.provider,
        emailAddress: profile.emailAddress,
      },
    },
  });

  const saved = existing
    ? await prisma.emailAccount.update({
        where: { id: existing.id },
        data: {
          providerAccountId: profile.providerAccountId,
          encryptedAccessToken,
          ...(encryptedRefreshToken ? { encryptedRefreshToken } : {}),
          tokenExpiresAt,
          scopes: tokens.scope ?? existing.scopes,
          syncCursor: existing.syncCursor ?? profile.historyId ?? null,
          connectionStatus: "connected",
          lastSyncError: null,
        },
      })
    : await prisma.emailAccount.create({
        data: {
          userId: params.userId,
          provider: provider.provider,
          providerAccountId: profile.providerAccountId,
          emailAddress: profile.emailAddress,
          encryptedAccessToken,
          encryptedRefreshToken: encryptedRefreshToken ?? null,
          tokenExpiresAt,
          scopes: tokens.scope ?? "",
          syncCursor: profile.historyId ?? null,
          connectionStatus: "connected",
        },
      });

  return serializeEmailAccount(saved);
}

export async function refreshEmailAccountToken(
  accountId: string,
  userId: string,
  provider: EmailProviderClient = defaultGmailProvider
): Promise<EmailAccountDto> {
  const account = await getEmailAccountForUser(accountId, userId);

  if (!account.encryptedRefreshToken) {
    const updated = await prisma.emailAccount.update({
      where: { id: account.id },
      data: {
        connectionStatus: "expired",
        lastSyncError: "No refresh token available. Please reconnect Gmail.",
      },
    });
    return serializeEmailAccount(updated);
  }

  const refreshToken = decryptToken(account.encryptedRefreshToken);

  try {
    const refreshed = await provider.refreshAccessToken(refreshToken);
    const updated = await prisma.emailAccount.update({
      where: { id: account.id },
      data: {
        encryptedAccessToken: encryptToken(refreshed.accessToken),
        ...(refreshed.refreshToken
          ? { encryptedRefreshToken: encryptToken(refreshed.refreshToken) }
          : {}),
        tokenExpiresAt: refreshed.expiresInSeconds
          ? new Date(Date.now() + refreshed.expiresInSeconds * 1000)
          : account.tokenExpiresAt,
        scopes: refreshed.scope ?? account.scopes,
        connectionStatus: "connected",
        lastSyncError: null,
      },
    });
    return serializeEmailAccount(updated);
  } catch (error) {
    const isRevoked =
      error instanceof ServiceError && error.code === "GMAIL_TOKEN_REVOKED";
    await prisma.emailAccount.update({
      where: { id: account.id },
      data: {
        connectionStatus: isRevoked ? "revoked" : "expired",
        lastSyncError:
          error instanceof Error ? error.message : "Token refresh failed.",
      },
    });
    throw error;
  }
}

export async function getValidAccessTokenForAccount(
  accountId: string,
  userId: string,
  provider: EmailProviderClient = defaultGmailProvider
): Promise<string> {
  const account = await getEmailAccountForUser(accountId, userId);
  const expiresSoon =
    account.tokenExpiresAt !== null &&
    account.tokenExpiresAt.getTime() <= Date.now() + 60_000;

  if (!expiresSoon && account.connectionStatus === "connected") {
    return decryptToken(account.encryptedAccessToken);
  }

  await refreshEmailAccountToken(account.id, userId, provider);
  const reloaded = await getEmailAccountForUser(account.id, userId);
  if (reloaded.connectionStatus !== "connected") {
    throw new ServiceError(
      401,
      "Email connection is no longer active. Please reconnect Gmail.",
      "EMAIL_CONNECTION_INACTIVE"
    );
  }
  return decryptToken(reloaded.encryptedAccessToken);
}

export async function disconnectEmailAccount(
  accountId: string,
  userId: string,
  options: { deleteImportedData?: boolean } = {},
  provider: EmailProviderClient = defaultGmailProvider
): Promise<{ disconnected: true; deletedAccount: boolean }> {
  const account = await getEmailAccountForUser(accountId, userId);

  const tokenToRevoke = account.encryptedRefreshToken
    ? decryptToken(account.encryptedRefreshToken)
    : decryptToken(account.encryptedAccessToken);

  await provider.revokeToken(tokenToRevoke);

  if (options.deleteImportedData ?? true) {
    await prisma.emailAccount.delete({
      where: { id: account.id },
    });
    return { disconnected: true, deletedAccount: true };
  }

  await prisma.emailAccount.update({
    where: { id: account.id },
    data: {
      encryptedAccessToken: encryptToken("revoked"),
      encryptedRefreshToken: null,
      tokenExpiresAt: null,
      connectionStatus: "disconnected",
      lastSyncError: null,
    },
  });
  return { disconnected: true, deletedAccount: false };
}
