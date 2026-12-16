import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  extractTokenFromRequest,
  hashSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";

describe("password hashing", () => {
  it("hashes passwords with unique per-user salts and verifies matches", () => {
    const hashA = hashPassword("super-secret-123");
    const hashB = hashPassword("super-secret-123");

    expect(hashA).not.toBe(hashB);
    expect(verifyPassword("super-secret-123", hashA)).toBe(true);
    expect(verifyPassword("wrong-password", hashA)).toBe(false);
  });

  it("rejects malformed stored password hashes safely", () => {
    expect(verifyPassword("anything", "not-a-valid-hash")).toBe(false);
    expect(verifyPassword("anything", "onlysalt:")).toBe(false);
  });
});

describe("session token helpers", () => {
  it("hashes raw tokens deterministically with SHA-256", () => {
    const digestA = hashSessionToken("token-123");
    const digestB = hashSessionToken("token-123");

    expect(digestA).toHaveLength(64);
    expect(digestA).toBe(digestB);
    expect(digestA).not.toBe("token-123");
  });

  it("prefers Authorization Bearer header over session cookie", () => {
    const request = new Request("http://localhost:3000/api/auth/me", {
      headers: {
        authorization: "Bearer mobile-token-abc",
        cookie: `${SESSION_COOKIE_NAME}=web-cookie-xyz`,
      },
    });

    expect(extractTokenFromRequest(request)).toBe("mobile-token-abc");
  });

  it("extracts URL-encoded session cookie when no Bearer header is sent", () => {
    const request = new Request("http://localhost:3000/api/profile", {
      headers: {
        cookie: `other=1; ${SESSION_COOKIE_NAME}=web%2Dtoken%2D123`,
      },
    });

    expect(extractTokenFromRequest(request)).toBe("web-token-123");
  });

  it("returns null when neither Bearer header nor session cookie is present", () => {
    const request = new Request("http://localhost:3000/api/profile");
    expect(extractTokenFromRequest(request)).toBeNull();
  });
});
