import { afterEach, describe, expect, it } from "vitest";
import {
  getPasswordStrength,
  mapAuthServerError,
  sanitizeReturnTo,
  validateEmailField,
  validateNameField,
  validatePasswordField,
} from "@/lib/auth/auth-validation";
import {
  buildSocialStartUrl,
  getSocialProviders,
  mapOAuthCallbackError,
} from "@/lib/auth/social-providers";

describe("auth-validation", () => {
  it("sanitizes returnTo to same-origin relative paths only", () => {
    expect(sanitizeReturnTo("/pipeline?kpi=closing_soon")).toBe(
      "/pipeline?kpi=closing_soon"
    );
    expect(sanitizeReturnTo("https://evil.example/phish")).toBe("/dashboard");
    expect(sanitizeReturnTo("//evil.example")).toBe("/dashboard");
    expect(sanitizeReturnTo("/\\evil")).toBe("/dashboard");
    expect(sanitizeReturnTo(undefined)).toBe("/dashboard");
  });

  it("validates name, email, and 8-char password rules matching backend", () => {
    expect(validateNameField("  ")).toBe("Enter your full name.");
    expect(validateNameField("Abebe")).toBeNull();

    expect(validateEmailField("")).toBe("Enter your email address.");
    expect(validateEmailField("not-an-email")).toBe(
      "Enter a valid email, like name@example.com."
    );
    expect(validateEmailField("student@university.edu")).toBeNull();

    expect(validatePasswordField("short", "register")).toBe(
      "Use at least 8 characters."
    );
    expect(validatePasswordField("eightchr", "register")).toBeNull();
    expect(validatePasswordField("", "login")).toBe("Enter your password.");
  });

  it("computes length-first password strength", () => {
    expect(getPasswordStrength("")).toEqual({
      score: 0,
      label: "",
      meetsMinLength: false,
    });
    expect(getPasswordStrength("1234567")).toEqual({
      score: 1,
      label: "Too short",
      meetsMinLength: false,
    });
    expect(getPasswordStrength("12345678")).toEqual({
      score: 2,
      label: "Good",
      meetsMinLength: true,
    });
    expect(getPasswordStrength("twelvecharss")).toEqual({
      score: 3,
      label: "Strong",
      meetsMinLength: true,
    });
  });

  it("maps server errors without revealing account existence on login", () => {
    expect(
      mapAuthServerError(401, "INVALID_CREDENTIALS", "Invalid email or password.", "login")
    ).toBe("That email and password don't match.");
    expect(
      mapAuthServerError(429, "RATE_LIMIT", "Wait 30 seconds before retrying.", "login")
    ).toBe("Wait 30 seconds before retrying.");
    expect(
      mapAuthServerError(500, undefined, "Internal error", "login")
    ).toBe("Something went wrong on our end. Please try again.");
  });
});

describe("social-providers", () => {
  const originalGoogle = process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED;
  const originalGithub = process.env.NEXT_PUBLIC_AUTH_GITHUB_ENABLED;

  afterEach(() => {
    process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED = originalGoogle;
    process.env.NEXT_PUBLIC_AUTH_GITHUB_ENABLED = originalGithub;
  });

  it("defaults both providers to disabled and respects independent flags", () => {
    delete process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED;
    delete process.env.NEXT_PUBLIC_AUTH_GITHUB_ENABLED;

    const defaults = getSocialProviders();
    expect(defaults.map((p) => [p.id, p.enabled])).toEqual([
      ["google", false],
      ["github", false],
    ]);

    process.env.NEXT_PUBLIC_AUTH_GITHUB_ENABLED = "true";
    const githubOnly = getSocialProviders();
    expect(githubOnly.map((p) => [p.id, p.enabled])).toEqual([
      ["google", false],
      ["github", true],
    ]);
  });

  it("builds startUrl with validated returnTo", () => {
    const [google] = getSocialProviders();
    expect(buildSocialStartUrl(google, "/profile")).toBe(
      "/api/auth/oauth/google/start?returnTo=%2Fprofile"
    );
    expect(buildSocialStartUrl(google, "https://evil.com")).toBe(
      "/api/auth/oauth/google/start?returnTo=%2Fdashboard"
    );
  });

  it("maps OAuth callback error codes to plain-language messages", () => {
    expect(mapOAuthCallbackError("cancelled", "Google")).toBe(
      "You cancelled the sign-in."
    );
    expect(mapOAuthCallbackError("unverified_email", "GitHub")).toBe(
      "GitHub couldn't confirm your email."
    );
    expect(mapOAuthCallbackError("account_exists_link", "Google")).toBe(
      "This email already has an account. Sign in with your password, then connect Google in your profile."
    );
    expect(mapOAuthCallbackError("server_error", "Google")).toBe(
      "Something went wrong. Try again or use email."
    );
  });
});
