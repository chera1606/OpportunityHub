import { errorResponse } from "@/lib/http";
import { logoutByRequest } from "@/lib/services/auth-service";
import { buildLogoutResponse } from "@/lib/auth/cookies";
import { assertSameOriginForCookieMutation } from "@/lib/security/csrf";

export async function POST(request: Request) {
    try {
        assertSameOriginForCookieMutation(request);
        await logoutByRequest(request);
        return buildLogoutResponse(request);
    } catch (error) {
        return errorResponse(error);
    }
}