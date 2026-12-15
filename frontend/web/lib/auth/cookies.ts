import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import type { AuthResult } from "@/lib/services/auth-service";

function shouldUseSecureCookie(request?: Request): boolean {
    if (process.env.COOKIE_SECURE === "true") {
        return true;
    }
    if (process.env.COOKIE_SECURE === "false") {
        return false;
    }
    if (request) {
        const forwardedProto = request.headers.get("x-forwarded-proto");
        if (forwardedProto) {
            return forwardedProto.split(",")[0]?.trim().toLowerCase() === "https";
        }
        try {
            return new URL(request.url).protocol === "https:";
        } catch {
            return false;
        }
    }
    return false;
}

export function buildAuthResponse(
    result: AuthResult,
    status = 200,
    request?: Request
): NextResponse {
    if (result.clientType === "web") {
        const response = NextResponse.json(
            {
                user: result.user,
                expiresAt: result.expiresAt.toISOString(),
            },
            { status }
        );

        response.cookies.set(SESSION_COOKIE_NAME, result.token, {
            httpOnly: true,
            sameSite: "lax",
            secure: shouldUseSecureCookie(request),
            path: "/",
            expires: result.expiresAt,
        });

        response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        response.headers.set("Pragma", "no-cache");
        return response;
    }

    const mobileResponse = NextResponse.json(
        {
            user: result.user,
            token: result.token,
            expiresAt: result.expiresAt.toISOString(),
        },
        { status }
    );
    mobileResponse.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    mobileResponse.headers.set("Pragma", "no-cache");
    return mobileResponse;
}

export function buildLogoutResponse(request?: Request): NextResponse {
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: shouldUseSecureCookie(request),
        path: "/",
        maxAge: 0,
    });
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    response.headers.set("Pragma", "no-cache");
    return response;
}