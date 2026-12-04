import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";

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