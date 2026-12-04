import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { AiServiceError } from "@/lib/ai-client";
import { authenticateRequest, type ActiveSession } from "@/lib/auth/session";

export class ServiceError extends Error {
    public readonly status: number;
    public readonly code?: string;

    constructor(status: number, message: string, code?: string) {
        super(message);
        this.name = "ServiceError";
        this.status = status;
        this.code = code;
    }
}

export async function requireAuth(request: Request): Promise<ActiveSession> {
    const session = await authenticateRequest(request);
    if (!session) {
        throw new ServiceError(401, "Authentication required.", "UNAUTHORIZED");
    }
    return session;
}

export async function readJsonBody<T>(request: Request): Promise<T> {
    try {
        return (await request.json()) as T;
    } catch {
        throw new ServiceError(400, "Request body must be valid JSON.", "INVALID_JSON");
    }
}

export async function readOptionalJsonBody<T>(
    request: Request,
    fallback: T
): Promise<T> {
    const raw = await request.text();
    if (!raw.trim()) {
        return fallback;
    }
    try {
        return JSON.parse(raw) as T;
    } catch {
        throw new ServiceError(400, "Request body must be valid JSON.", "INVALID_JSON");
    }
}

export function errorResponse(error: unknown): NextResponse {
    unstable_rethrow(error);

    if (error instanceof ServiceError) {
        return NextResponse.json(
            { error: error.message, ...(error.code ? { code: error.code } : {}) },
            { status: error.status }
        );
    }

    if (error instanceof AiServiceError) {
        return NextResponse.json(
            { error: error.message, ...(error.rule ? { rule: error.rule } : {}) },
            { status: error.status }
        );
    }

    console.error("Unhandled BFF error:", error);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
}