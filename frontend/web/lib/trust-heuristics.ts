import type { TrustTier } from "@/components/dashboard/types";

/**
 * Classifies an opportunity's trust tier based on its ingestion source channel.
 * - OFFICIAL: Structured public API feeds (Remotive, Arbeitnow, The Muse, RemoteOK)
 * - COMMUNITY: Public Telegram channels and RSS/Atom feeds
 * - UNVERIFIED: User-pasted URLs or unstructured text postings
 */
export function inferTrustTier(sourceName?: string | null): TrustTier {
  const normalized = (sourceName ?? "").trim().toLowerCase();
  if (
    normalized === "remotive" ||
    normalized === "arbeitnow" ||
    normalized === "themuse" ||
    normalized === "remoteok"
  ) {
    return "OFFICIAL";
  }
  if (
    normalized === "rss" ||
    normalized === "telegram" ||
    normalized === "afriwork" ||
    normalized.includes("t.me")
  ) {
    return "COMMUNITY";
  }
  return "UNVERIFIED";
}

/**
 * Flags high-risk scam cues or unverified external sources for user awareness.
 */
export function inferScamWarnings(
  description?: string | null,
  trustTier: TrustTier = "UNVERIFIED"
): string[] {
  const warnings: string[] = [];
  const lower = (description ?? "").toLowerCase();
  if (
    lower.includes("registration fee") ||
    lower.includes("pay deposit") ||
    lower.includes("send money") ||
    lower.includes("application fee")
  ) {
    warnings.push("Suspicious fee or payment mention detected in posting text.");
  }
  if (trustTier === "UNVERIFIED") {
    warnings.push(
      "Direct pasted/external link — confirm the domain matches the employer's official site."
    );
  }
  return warnings;
}
