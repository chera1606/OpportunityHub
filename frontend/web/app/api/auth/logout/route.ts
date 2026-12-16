import { errorResponse } from "@/lib/http";
import { logoutByRequest } from "@/lib/services/auth-service";
import { buildLogoutResponse } from "@/lib/auth/cookies";

export async function POST(request: Request) {
    try {
        await logoutByRequest(request);
        return buildLogoutResponse(request);
    } catch (error) {
        return errorResponse(error);
    }
}