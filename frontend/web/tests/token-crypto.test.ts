import { afterEach, describe, expect, it } from "vitest";
import { decryptToken, encryptToken } from "@/lib/security/token-crypto";

describe("token-crypto", () => {
  const originalKey = process.env.EMAIL_TOKEN_ENCRYPTION_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.EMAIL_TOKEN_ENCRYPTION_KEY;
    } else {
      process.env.EMAIL_TOKEN_ENCRYPTION_KEY = originalKey;
    }
  });

  it("encrypts and decrypts tokens with unique random IVs", () => {
    process.env.EMAIL_TOKEN_ENCRYPTION_KEY =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    const first = encryptToken("ya29.a0AfH6SM_test_access_token");
    const second = encryptToken("ya29.a0AfH6SM_test_access_token");

    expect(first).not.toBe(second);
    expect(first.startsWith("v1:")).toBe(true);
    expect(first).not.toContain("ya29.a0AfH6SM");
    expect(decryptToken(first)).toBe("ya29.a0AfH6SM_test_access_token");
    expect(decryptToken(second)).toBe("ya29.a0AfH6SM_test_access_token");
  });

  it("rejects tampered ciphertext", () => {
    process.env.EMAIL_TOKEN_ENCRYPTION_KEY = "test-passphrase-key";
    const encrypted = encryptToken("secret-refresh-token");
    const parts = encrypted.split(":");
    parts[3] = `${parts[3].slice(0, -2)}AA`;

    expect(() => decryptToken(parts.join(":"))).toThrow(
      "Unable to decrypt stored email token."
    );
  });

  it("rejects malformed token payloads", () => {
    expect(() => decryptToken("not-a-valid-token")).toThrow(
      "Stored token format is invalid."
    );
  });
});
