import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { buildLogoutResponse } from "@/lib/auth/cookies";
import { errorResponse, requireAuth } from "@/lib/http";
import { prisma } from "@/lib/prisma";

function getUserDocumentDir(userId: string): string | null {
    const cleaned = userId.trim();
    if (!/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
        return null;
    }
    const baseDir = process.env.DOCUMENT_STORAGE_DIR?.trim()
        ? path.resolve(process.env.DOCUMENT_STORAGE_DIR.trim())
        : path.resolve(process.cwd(), "storage", "documents");
    return path.join(baseDir, cleaned);
}

export async function GET(request: Request) {
    try {
        const session = await requireAuth(request);
        return NextResponse.json({
            user: session.user,
            clientType: session.clientType,
            expiresAt: session.expiresAt.toISOString(),
        });
    } catch (error) {
        return errorResponse(error);
    }
}

export async function DELETE(request: Request) {
    try {
        const session = await requireAuth(request);
        const docDir = getUserDocumentDir(session.user.id);
        if (docDir) {
            await fs.rm(docDir, { recursive: true, force: true }).catch(() => {});
        }
        await prisma.user.delete({
            where: { id: session.user.id },
        });
        return buildLogoutResponse(request);
    } catch (error) {
        return errorResponse(error);
    }
}
