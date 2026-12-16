export type DetectedSourceKind =
  | "empty"
  | "telegram"
  | "rss"
  | "webpage"
  | "unsupported";

export interface DetectedSourceInfo {
  kind: DetectedSourceKind;
  apiKind: "rss" | "telegram" | "webpage";
  label: string;
  helperText: string;
  suggestedName: string;
}

export interface StoredSourceHealth {
  checkedAt: string;
  errorsByKey: Record<string, string>;
}

const SOURCE_HEALTH_STORAGE_KEY = "opportunityhub:last_source_health";

export function detectCustomSourceUrl(rawUrl: string): DetectedSourceInfo {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      kind: "empty",
      apiKind: "rss",
      label: "",
      helperText: "",
      suggestedName: "",
    };
  }

  let parsed: URL | null = null;
  try {
    parsed = new URL(trimmed);
  } catch {
    parsed = null;
  }

  const lower = trimmed.toLowerCase();
  const host = parsed?.hostname.toLowerCase() ?? "";

  if (
    host.includes("linkedin.com") ||
    host.includes("x.com") ||
    host.includes("twitter.com") ||
    host.includes("facebook.com") ||
    host.includes("instagram.com")
  ) {
    return {
      kind: "unsupported",
      apiKind: "webpage",
      label: "Login-walled social site",
      helperText:
        "This site blocks automatic feed collection. Copy a single job post and paste it into Analyze on Discover instead.",
      suggestedName: host,
    };
  }

  if (
    host === "t.me" ||
    host === "www.t.me" ||
    host === "telegram.me" ||
    host === "www.telegram.me"
  ) {
    const segments = (parsed?.pathname ?? "").split("/").filter(Boolean);
    const cleaned = segments[0]?.toLowerCase() === "s" ? segments.slice(1) : segments;
    const handle = cleaned[0] ?? "Telegram";
    return {
      kind: "telegram",
      apiKind: "telegram",
      label: "Public Telegram channel detected",
      helperText:
        "Public preview posts are fetched whenever you click Collect live jobs.",
      suggestedName: `Telegram: ${handle}`,
    };
  }

  if (
    lower.endsWith(".xml") ||
    lower.includes("/rss") ||
    lower.includes("/feed") ||
    lower.includes("/atom")
  ) {
    return {
      kind: "rss",
      apiKind: "rss",
      label: "RSS / Atom feed detected",
      helperText:
        "Feed entries are checked whenever you run Collect live jobs.",
      suggestedName: host.replace(/^www\./, "") || "RSS Feed",
    };
  }

  return {
    kind: "webpage",
    apiKind: "webpage",
    label: "Webpage link detected",
    helperText:
      "Works best with RSS/Atom XML feeds or public Telegram channel links (t.me/channel). You can change the type below if needed.",
    suggestedName: host.replace(/^www\./, "") || "Custom Source",
  };
}

export function formatSourceHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return rawUrl;
  }
}

export function formatFriendlySourceError(rawError: string): {
  reason: string;
  howToFix: string;
} {
  const lower = rawError.toLowerCase();
  if (lower.includes("403") || lower.includes("forbidden")) {
    return {
      reason: "The website blocked automated requests (403).",
      howToFix:
        "Pause this source for now, or copy individual job links into Analyze on Discover.",
    };
  }
  if (lower.includes("302") || lower.includes("login")) {
    return {
      reason: "The link redirects to a sign-in page.",
      howToFix:
        "Remove this feed and paste single posts into Analyze on Discover.",
    };
  }
  if (lower.includes("syntax error") || lower.includes("not well-formed")) {
    return {
      reason: "This URL returned HTML instead of a valid RSS/Atom XML feed.",
      howToFix:
        "Check that the URL ends in /feed, /rss, or .xml, or switch to a Telegram channel link.",
    };
  }
  if (lower.includes("no public telegram posts")) {
    return {
      reason: "No public Telegram preview posts were found.",
      howToFix:
        "Make sure this is a public channel (not a private group or invite link).",
    };
  }
  return {
    reason: "Could not read this feed during the last sync.",
    howToFix: "Click Retry or verify the link opens in your browser.",
  };
}

export function saveLastSourceErrors(sourceErrors: string[]): void {
  if (typeof window === "undefined") return;
  const errorsByKey: Record<string, string> = {};
  for (const entry of sourceErrors) {
    const colonIdx = entry.indexOf(":");
    if (colonIdx > 0) {
      const key = entry.slice(0, colonIdx).trim().toLowerCase();
      const msg = entry.slice(colonIdx + 1).trim();
      if (key) errorsByKey[key] = msg;
    }
  }
  const payload: StoredSourceHealth = {
    checkedAt: new Date().toISOString(),
    errorsByKey,
  };
  try {
    window.localStorage.setItem(
      SOURCE_HEALTH_STORAGE_KEY,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLastSourceHealth(): StoredSourceHealth | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SOURCE_HEALTH_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSourceHealth;
  } catch {
    return null;
  }
}
