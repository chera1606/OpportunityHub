import { sanitizeReturnTo } from "@/lib/auth/auth-validation";

export type SocialProviderId = "google" | "github";

export interface SocialProviderConfig {
  id: SocialProviderId;
  label: string;
  providerName: string;
  enabled: boolean;
  startUrl: string;
}

/**
 * Typed extension point for the planned GitHub evidence matcher.
 * When GitHub OAuth is wired up on the backend, a successful sign-in can
 * prefill the candidate's profile GitHub URL without calling any GitHub API yet.
 */
export interface GithubProfilePrefill {
  githubUrl?: string;
  name?: string;
}

export type OAuthCallbackErrorCode =
  | "cancelled"
  | "unverified_email"
  | "account_exists_link"
  | "unknown";

export function getSocialProviders(): SocialProviderConfig[] {
  const googleEnabled =
    process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "true" ||
    Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() &&
        process.env.GOOGLE_CLIENT_SECRET?.trim()
    );
  const githubEnabled =
    process.env.NEXT_PUBLIC_AUTH_GITHUB_ENABLED === "true" ||
    Boolean(
      process.env.GITHUB_CLIENT_ID?.trim() &&
        process.env.GITHUB_CLIENT_SECRET?.trim()
    );

  return [
    {
      id: "google",
      label: "Continue with Google",
      providerName: "Google",
      enabled: googleEnabled,
      startUrl: "/api/auth/oauth/google/start",
    },
    {
      id: "github",
      label: "Continue with GitHub",
      providerName: "GitHub",
      enabled: githubEnabled,
      startUrl: "/api/auth/oauth/github/start",
    },
  ];
}

export function buildSocialStartUrl(
  provider: SocialProviderConfig,
  returnTo: string | null | undefined
): string {
  const safeReturnTo = sanitizeReturnTo(returnTo);
  const sep = provider.startUrl.includes("?") ? "&" : "?";
  return `${provider.startUrl}${sep}returnTo=${encodeURIComponent(safeReturnTo)}`;
}

export function mapOAuthCallbackError(
  code: string | null | undefined,
  providerName = "Google"
): string | null {
  if (!code) return null;
  switch (code) {
    case "cancelled":
      return "You cancelled the sign-in.";
    case "unverified_email":
      return `${providerName} couldn't confirm your email.`;
    case "account_exists_link":
      return `This email already has an account. Sign in with your password, then connect ${providerName} in your profile.`;
    default:
      return "Something went wrong. Try again or use email.";
  }
}
