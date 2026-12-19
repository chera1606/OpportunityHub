import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE_NAME = "oh_session";
const SESSION_TTL_DAYS = 7;
const MAX_ACTIVE_SESSIONS_PER_USER = 10;

export type ClientType = "web" | "mobile" | "telegram";

export interface AuthUser {
    id: string;
    email: string;
    name: string;
}

export interface ActiveSession {
    sessionId: string;
    clientType: string;
    expiresAt: Date;
    user: AuthUser;
}

export function hashSessionToken(rawToken: string): string {
    return createHash("sha256").update(rawToken).digest("hex");
}

export async function createAuthSession(
    userId: string,
    clientType: ClientType = "web"
): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString("hex");
    const tokenHash = hashSessionToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

    // Prune already-expired sessions and keep concurrent sessions bounded per user.
    if (typeof prisma.authSession.deleteMany === "function") {
        try {
            await Promise.resolve(
                prisma.authSession.deleteMany({
                    where: {
                        userId,
                        expiresAt: { lte: now },
                    },
                })
            );
        } catch {
            // Non-blocking cleanup
        }
    }

    if (typeof prisma.authSession.findMany === "function") {
        try {
            const existingSessions = await Promise.resolve(
                prisma.authSession.findMany({
                    where: { userId },
                    orderBy: { createdAt: "desc" },
                    select: { id: true },
                })
            );
            if (Array.isArray(existingSessions) && existingSessions.length >= MAX_ACTIVE_SESSIONS_PER_USER) {
                const staleIds = existingSessions
                    .slice(MAX_ACTIVE_SESSIONS_PER_USER - 1)
                    .map((s) => s.id);
                if (staleIds.length > 0 && typeof prisma.authSession.deleteMany === "function") {
                    await Promise.resolve(
                        prisma.authSession.deleteMany({ where: { id: { in: staleIds } } })
                    );
                }
            }
        } catch {
            // Non-blocking cleanup
        }
    }

    await prisma.authSession.create({
        data: {
            tokenHash,
            userId,
            clientType,
            expiresAt,
        },
    });

    return { token, expiresAt };
}

export async function revokeAllUserSessions(userId: string): Promise<number> {
    const res = await prisma.authSession.deleteMany({
        where: { userId },
    });
    return res.count;
}

export async function revokeAuthSession(rawToken: string): Promise<void> {
    const tokenHash = hashSessionToken(rawToken);
    await prisma.authSession.deleteMany({
        where: { tokenHash },
    });
}

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
    if (!cookieHeader) {
        return null;
    }
    const pairs = cookieHeader.split(";");
    for (const pair of pairs) {
        const separatorIndex = pair.indexOf("=");
        if (separatorIndex === -1) {
            continue;
        }
        const key = pair.slice(0, separatorIndex).trim();
        if (key === name) {
            const value = pair.slice(separatorIndex + 1).trim();
            if (!value) {
                return null;
            }
            try {
                return decodeURIComponent(value);
            } catch {
                return value;
            }
        }
    }
    return null;
}

export function extractTokenFromRequest(request: Request): string | null {
    const authHeader = request.headers.get("authorization");
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
        const bearerToken = authHeader.slice(7).trim();
        if (bearerToken) {
            return bearerToken;
        }
    }

    return parseCookieValue(request.headers.get("cookie"), SESSION_COOKIE_NAME);
}

export async function resolveSessionByToken(
    rawToken: string | null
): Promise<ActiveSession | null> {
    if (!rawToken) {
        return null;
    }

    const tokenHash = hashSessionToken(rawToken);
    const record = await prisma.authSession.findUnique({
        where: { tokenHash },
        include: {
            user: {
                select: {
                    id: true,
                    email: true,
                    name: true,
                },
            },
        },
    });

    if (!record) {
        return null;
    }

    if (record.expiresAt <= new Date()) {
        await prisma.authSession.delete({ where: { id: record.id } }).catch(() => { });
        return null;
    }

    return {
        sessionId: record.id,
        clientType: record.clientType,
        expiresAt: record.expiresAt,
        user: record.user,
    };
}

export async function authenticateRequest(request: Request): Promise<ActiveSession | null> {
    const token = extractTokenFromRequest(request);
    return resolveSessionByToken(token);
}

export const getServerCookieSession = cache(
    async (): Promise<ActiveSession | null> => {
        const cookieStore = await cookies();
        const token = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
        return resolveSessionByToken(token);
    }
);