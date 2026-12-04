import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import type { AuthResult } from "@/lib/services/auth-service";

export function buildAuthResponse(result: AuthResult, status = 200): NextResponse {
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
            secure: process.env.NODE_ENV === "production",
            path: "/",
            expires: result.expiresAt,
        });

        return response;
    }

    return NextResponse.json(
        {
            user: result.user,
            token: result.token,
            expiresAt: result.expiresAt.toISOString(),
        },
        { status }
    );
}

export function buildLogoutResponse(): NextResponse {
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
    });
    return response;
}