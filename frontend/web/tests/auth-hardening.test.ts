import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    authSession: {
      create: vi.fn(),
      deleteMany: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { shouldUseSecureCookie } from "@/lib/auth/cookies";
import { createAuthSession, revokeAllUserSessions } from "@/lib/auth/session";
import { registerUser } from "@/lib/services/auth-service";

describe("auth production hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.authSession.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.authSession.findMany.mockResolvedValue([]);
    mockPrisma.authSession.create.mockResolvedValue({ id: "sess_1" });
  });

  it("blocks cross-origin CSRF POST to /api/auth/logout", async () => {
    const req = new Request("https://opportunityhub.app/api/auth/logout", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        host: "opportunityhub.app",
      },
    });
    const res = await logoutPost(req);
    expect(res.status).toBe(403);
    expect(mockPrisma.authSession.deleteMany).not.toHaveBeenCalled();
  });

  it("rejects common weak passwords and email-derived passwords on register", async () => {
    await expect(
      registerUser({
        email: "cherinet@example.com",
        password: "password",
        name: "Cherinet",
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      registerUser({
        email: "cherinet@example.com",
        password: "aaaaaaaa",
        name: "Cherinet",
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      registerUser({
        email: "cherinet@example.com",
        password: "cherinet2026!",
        name: "Cherinet",
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it("prunes expired and excess active sessions on createAuthSession", async () => {
    mockPrisma.authSession.findMany.mockResolvedValue(
      Array.from({ length: 12 }, (_, idx) => ({ id: `s_${idx}` }))
    );

    const session = await createAuthSession("user_1", "web");
    expect(session.token).toHaveLength(64);
    expect(mockPrisma.authSession.deleteMany).toHaveBeenCalledTimes(2);
    expect(mockPrisma.authSession.deleteMany).toHaveBeenNthCalledWith(2, {
      where: { id: { in: ["s_9", "s_10", "s_11"] } },
    });

    mockPrisma.authSession.deleteMany.mockResolvedValueOnce({ count: 4 });
    const count = await revokeAllUserSessions("user_1");
    expect(count).toBe(4);
  });

  it("detects secure cookie requirement from x-forwarded-proto", () => {
    const httpsReq = new Request("http://internal/api/auth/login", {
      headers: { "x-forwarded-proto": "https" },
    });
    expect(shouldUseSecureCookie(httpsReq)).toBe(true);

    const httpReq = new Request("http://localhost:3000/api/auth/login");
    expect(shouldUseSecureCookie(httpReq)).toBe(false);
  });
});
