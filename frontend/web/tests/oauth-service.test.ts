import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), create: vi.fn() },
  candidateProfile: { updateMany: vi.fn() },
  authSession: { create: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import {
  completeSocialOAuthCallback,
  createSocialAuthorizationSession,
  OAuthFlowError,
} from "@/lib/auth/oauth-service";

describe("Social OAuth sign-in/sign-up service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GITHUB_CLIENT_ID = "gh_client";
    process.env.GITHUB_CLIENT_SECRET = "gh_secret";
    process.env.EMAIL_TOKEN_ENCRYPTION_KEY =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a new user via GitHub OAuth and prefills githubUrl on profile", async () => {
    const { authUrl, cookieValue } = createSocialAuthorizationSession(
      "github",
      "http://localhost:3000",
      "/dashboard"
    );
    const parsedAuth = new URL(authUrl);
    const state = parsedAuth.searchParams.get("state")!;
    expect(parsedAuth.hostname).toBe("github.com");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "gho_123" }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            login: "selamdev",
            name: "Selam",
            html_url: "https://github.com/selamdev",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([{ email: "selam@example.com", primary: true, verified: true }]),
          { status: 200 }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({ id: "u_gh_1" });
    mockPrisma.authSession.create.mockResolvedValue({ id: "sess_1" });

    const result = await completeSocialOAuthCallback({
      provider: "github",
      origin: "http://localhost:3000",
      code: "code_123",
      state,
      encodedStateCookie: cookieValue,
    });

    expect(result.returnTo).toBe("/dashboard");
    expect(result.token).toHaveLength(64);
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: "selam@example.com",
          passwordHash: "oauth:github",
          profile: { create: { githubUrl: "https://github.com/selamdev" } },
        }),
      })
    );
  });

  it("blocks auto-linking if email already belongs to a password-registered account", async () => {
    const { authUrl, cookieValue } = createSocialAuthorizationSession(
      "github",
      "http://localhost:3000",
      "/dashboard"
    );
    const state = new URL(authUrl).searchParams.get("state")!;

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ access_token: "gho_123" }), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ login: "selamdev" }), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify([{ email: "selam@example.com", primary: true, verified: true }]),
            { status: 200 }
          )
        )
    );

    mockPrisma.user.findUnique.mockResolvedValue({
      id: "u_pw",
      passwordHash: "salt123:hexhash456",
    });

    await expect(
      completeSocialOAuthCallback({
        provider: "github",
        origin: "http://localhost:3000",
        code: "code_123",
        state,
        encodedStateCookie: cookieValue,
      })
    ).rejects.toMatchObject({
      name: "OAuthFlowError",
      code: "account_exists_link",
    });
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });
});
