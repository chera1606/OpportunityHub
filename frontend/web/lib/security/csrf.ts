import { ServiceError } from "@/lib/http";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function getAllowedOrigins(request: Request): Set<string> {
  const allowed = new Set<string>();

  try {
    allowed.add(new URL(request.url).origin.toLowerCase());
  } catch {
    // Ignore malformed request.url in synthetic tests
  }

  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim();
  if (host) {
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    let fallbackProto = "http";
    try {
      fallbackProto = new URL(request.url).protocol.replace(":", "") || "http";
    } catch {
      fallbackProto = "http";
    }
    const proto = forwardedProto || fallbackProto;
    allowed.add(`${proto}://${host}`.toLowerCase());
  }

  const configured = process.env.ALLOWED_ORIGINS;
  if (configured) {
    for (const entry of configured.split(",")) {
      const cleaned = entry.trim().toLowerCase().replace(/\/+$/, "");
      if (cleaned) {
        allowed.add(cleaned);
      }
    }
  }

  return allowed;
}

function hasBearerAuth(request: Request): boolean {
  const auth = request.headers.get("authorization");
  return Boolean(auth && auth.toLowerCase().startsWith("bearer ") && auth.slice(7).trim());
}

/**
 * Defense-in-depth CSRF check for cookie-authenticated state-changing requests.
 * Rejects cross-site `Sec-Fetch-Site` or mismatched `Origin`/`Referer` with 403.
 */
export function assertSameOriginForCookieMutation(request: Request): void {
  const method = (request.method || "GET").toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return;
  }

  if (hasBearerAuth(request)) {
    return;
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    throw new ServiceError(
      403,
      "Cross-site mutating requests are not permitted.",
      "CSRF_BLOCKED"
    );
  }

  const allowedOrigins = getAllowedOrigins(request);
  const originHeader = request.headers.get("origin")?.trim().toLowerCase();

  if (originHeader) {
    if (originHeader === "null" || !allowedOrigins.has(originHeader)) {
      throw new ServiceError(
        403,
        "Request origin is not permitted.",
        "CSRF_BLOCKED"
      );
    }
    return;
  }

  const refererHeader = request.headers.get("referer")?.trim();
  if (refererHeader) {
    let refererOrigin: string;
    try {
      refererOrigin = new URL(refererHeader).origin.toLowerCase();
    } catch {
      throw new ServiceError(
        403,
        "Invalid request referer.",
        "CSRF_BLOCKED"
      );
    }
    if (!allowedOrigins.has(refererOrigin)) {
      throw new ServiceError(
        403,
        "Request referer origin is not permitted.",
        "CSRF_BLOCKED"
      );
    }
  }
}
