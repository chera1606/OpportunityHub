import { errorResponse, requireAuth } from "@/lib/http";
import { buildLogoutResponse } from "@/lib/auth/cookies";
import { revokeAllUserSessions } from "@/lib/auth/session";

export async function POST(request: Request) {
    try {
        const session = await requireAuth(request);
        const revokedCount = await revokeAllUserSessions(session.user.id);
        const response = buildLogoutResponse(request);
        response.headers.set("X-Sessions-Revoked", String(revokedCount));
        return response;
    } catch (error) {
        return errorResponse(error);
    }
}
