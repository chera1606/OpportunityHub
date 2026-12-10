import { describe, expect, it } from "vitest";
import { ServiceError } from "@/lib/http";
import { assertSameOriginForCookieMutation } from "@/lib/security/csrf";

describe("CSRF Origin/Referer protection", () => {
  it("blocks cross-origin POST with cookie authentication", () => {
    const req = new Request("http://localhost:3000/api/opportunities/saved", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://evil.example.com",
        cookie: "oh_session=abc",
      },
    });

    expect(() => assertSameOriginForCookieMutation(req)).toThrow(ServiceError);
    try {
      assertSameOriginForCookieMutation(req);
    } catch (err) {
      expect(err).toMatchObject({ status: 403, code: "CSRF_BLOCKED" });
    }
  });

  it("blocks Sec-Fetch-Site: cross-site and mismatched Referer", () => {
    const secFetchReq = new Request("http://localhost:3000/api/profile", {
      method: "PUT",
      headers: {
        "sec-fetch-site": "cross-site",
        cookie: "oh_session=abc",
      },
    });
    expect(() => assertSameOriginForCookieMutation(secFetchReq)).toThrow(
      ServiceError
    );

    const refererReq = new Request("http://localhost:3000/api/sources", {
      method: "DELETE",
      headers: {
        host: "localhost:3000",
        referer: "https://evil.example.com/attack.html",
        cookie: "oh_session=abc",
      },
    });
    expect(() => assertSameOriginForCookieMutation(refererReq)).toThrow(
      ServiceError
    );
  });

  it("allows same-origin POST and reverse-proxy x-forwarded-* origins", () => {
    const sameOriginReq = new Request("http://localhost:3000/api/chat", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        cookie: "oh_session=abc",
      },
    });
    expect(() => assertSameOriginForCookieMutation(sameOriginReq)).not.toThrow();

    const proxiedReq = new Request("http://127.0.0.1:3000/api/chat", {
      method: "POST",
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "app.opportunityhub.dev",
        origin: "https://app.opportunityhub.dev",
        cookie: "oh_session=abc",
      },
    });
    expect(() => assertSameOriginForCookieMutation(proxiedReq)).not.toThrow();
  });

  it("skips CSRF check for safe GET requests and Bearer token clients", () => {
    const getReq = new Request("http://localhost:3000/api/profile", {
      method: "GET",
      headers: {
        origin: "https://evil.example.com",
        cookie: "oh_session=abc",
      },
    });
    expect(() => assertSameOriginForCookieMutation(getReq)).not.toThrow();

    const bearerReq = new Request("http://localhost:3000/api/chat", {
      method: "POST",
      headers: {
        authorization: "Bearer mobile-session-token",
        origin: "https://evil.example.com",
      },
    });
    expect(() => assertSameOriginForCookieMutation(bearerReq)).not.toThrow();
  });
});
