import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  emailAccount: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { ServiceError } from "@/lib/http";
import type { EmailProviderClient } from "@/lib/email/types";
import { encryptToken } from "@/lib/security/token-crypto";
import {
  completeGmailOAuthCallback,
  createGmailAuthorizationSession,
  disconnectEmailAccount,
  listEmailAccountsForUser,
  refreshEmailAccountToken,
} from "@/lib/services/email-account-service";

function makeFakeProvider(
  overrides: Partial<EmailProviderClient> = {}
): EmailProviderClient {
  return {
    provider: "gmail",
    isConfigured: () => true,
    buildAuthorizationUrl: ({ state, codeChallenge }) =>
      `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(
        state
      )}&code_challenge=${encodeURIComponent(codeChallenge ?? "")}`,
    exchangeCodeForTokens: vi.fn().mockResolvedValue({
      accessToken: "access-token-123",
      refreshToken: "refresh-token-456",
      expiresInSeconds: 3600,
      scope: "https://www.googleapis.com/auth/gmail.readonly",
    }),
    refreshAccessToken: vi.fn().mockResolvedValue({
      accessToken: "new-access-token-789",
      refreshToken: "refresh-token-456",
      expiresInSeconds: 3600,
      scope: "https://www.googleapis.com/auth/gmail.readonly",
    }),
    fetchUserProfile: vi.fn().mockResolvedValue({
      providerAccountId: "google-sub-1",
      emailAddress: "student@example.com",
      historyId: "991122",
    }),
    revokeToken: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("email-account-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("never exposes encrypted tokens in listEmailAccountsForUser", async () => {
    const now = new Date("2026-12-08T12:00:00.000Z");
    mockPrisma.emailAccount.findMany.mockResolvedValue([
      {
        id: "acc_1",
        userId: "user_a",
        provider: "gmail",
        providerAccountId: "sub_1",
        emailAddress: "student@example.com",
        encryptedAccessToken: "v1:secret:secret:secret",
        encryptedRefreshToken: "v1:secret:secret:secret",
        tokenExpiresAt: now,
        scopes: "https://www.googleapis.com/auth/gmail.readonly",
        syncCursor: "12345",
        lastSyncedAt: null,
        lastSyncError: null,
        connectionStatus: "connected",
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const accounts = await listEmailAccountsForUser("user_a");
    expect(accounts).toHaveLength(1);
    expect(accounts[0].emailAddress).toBe("student@example.com");
    expect(accounts[0].hasRefreshToken).toBe(true);
    expect("encryptedAccessToken" in accounts[0]).toBe(false);
    expect("encryptedRefreshToken" in accounts[0]).toBe(false);
  });

  it("completes OAuth callback with valid state and stores encrypted tokens", async () => {
    const provider = makeFakeProvider();
    const session = createGmailAuthorizationSession(
      "user_a",
      "student@example.com",
      provider
    );
    const parsedUrl = new URL(session.authUrl);
    const state = parsedUrl.searchParams.get("state") ?? "";

    mockPrisma.emailAccount.findUnique.mockResolvedValue(null);
    mockPrisma.emailAccount.create.mockImplementation(async ({ data }) => ({
      id: "acc_new",
      ...data,
      lastSyncedAt: null,
      lastSyncError: null,
      createdAt: new Date("2026-12-08T12:00:00.000Z"),
      updatedAt: new Date("2026-12-08T12:00:00.000Z"),
    }));

    const account = await completeGmailOAuthCallback({
      userId: "user_a",
      code: "auth-code-1",
      state,
      encodedStateCookie: session.cookieValue,
      provider,
    });

    expect(account.emailAddress).toBe("student@example.com");
    expect(account.syncCursor).toBe("991122");
    const createCall = mockPrisma.emailAccount.create.mock.calls[0][0];
    expect(createCall.data.encryptedAccessToken).not.toContain(
      "access-token-123"
    );
    expect(createCall.data.encryptedRefreshToken).not.toContain(
      "refresh-token-456"
    );
  });

  it("rejects OAuth callback when state mismatches (CSRF protection)", async () => {
    const provider = makeFakeProvider();
    const session = createGmailAuthorizationSession("user_a", undefined, provider);

    await expect(
      completeGmailOAuthCallback({
        userId: "user_a",
        code: "auth-code-1",
        state: "tampered-state",
        encodedStateCookie: session.cookieValue,
        provider,
      })
    ).rejects.toMatchObject({ code: "OAUTH_STATE_MISMATCH" });
  });

  it("prevents cross-user OAuth callback completion", async () => {
    const provider = makeFakeProvider();
    const session = createGmailAuthorizationSession("user_a", undefined, provider);
    const state = new URL(session.authUrl).searchParams.get("state") ?? "";

    await expect(
      completeGmailOAuthCallback({
        userId: "user_b",
        code: "auth-code-1",
        state,
        encodedStateCookie: session.cookieValue,
        provider,
      })
    ).rejects.toMatchObject({ code: "OAUTH_USER_MISMATCH" });
  });

  it("marks account revoked when Google rejects refresh token", async () => {
    const provider = makeFakeProvider({
      refreshAccessToken: vi
        .fn()
        .mockRejectedValue(
          new ServiceError(401, "Token has been revoked.", "GMAIL_TOKEN_REVOKED")
        ),
    });

    mockPrisma.emailAccount.findFirst.mockResolvedValue({
      id: "acc_1",
      userId: "user_a",
      provider: "gmail",
      providerAccountId: "sub_1",
      emailAddress: "student@example.com",
      encryptedAccessToken: encryptToken("old-access"),
      encryptedRefreshToken: encryptToken("old-refresh"),
      tokenExpiresAt: new Date("2026-12-08T10:00:00.000Z"),
      scopes: "",
      syncCursor: null,
      lastSyncedAt: null,
      lastSyncError: null,
      connectionStatus: "connected",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    mockPrisma.emailAccount.update.mockResolvedValue({});

    await expect(
      refreshEmailAccountToken("acc_1", "user_a", provider)
    ).rejects.toMatchObject({ code: "GMAIL_TOKEN_REVOKED" });

    expect(mockPrisma.emailAccount.update).toHaveBeenCalledWith({
      where: { id: "acc_1" },
      data: expect.objectContaining({
        connectionStatus: "revoked",
      }),
    });
  });

  it("enforces per-user ownership on disconnect", async () => {
    mockPrisma.emailAccount.findFirst.mockResolvedValue(null);

    await expect(
      disconnectEmailAccount("acc_user_a", "user_b")
    ).rejects.toMatchObject({
      status: 404,
      code: "EMAIL_ACCOUNT_NOT_FOUND",
    });
    expect(mockPrisma.emailAccount.delete).not.toHaveBeenCalled();
  });
});
