import { readJsonBody, errorResponse } from "@/lib/http";
import { enforceAuthRateLimit } from "@/lib/security/rate-limiter";
import { registerUser, type RegisterInput } from "@/lib/services/auth-service";
import { buildAuthResponse } from "@/lib/auth/cookies";

export async function POST(request: Request) {
    try {
        enforceAuthRateLimit(request, "register");
        const body = await readJsonBody<RegisterInput>(request);
        const result = await registerUser(body);
        return buildAuthResponse(result, 201, request);
    } catch (error) {
        return errorResponse(error);
    }
}