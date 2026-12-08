import { readJsonBody, errorResponse } from "@/lib/http";
import { loginUser, type LoginInput } from "@/lib/services/auth-service";
import { buildAuthResponse } from "@/lib/auth/cookies";

export async function POST(request: Request) {
    try {
        const body = await readJsonBody<LoginInput>(request);
        const result = await loginUser(body);
        return buildAuthResponse(result, 200, request);
    } catch (error) {
        return errorResponse(error);
    }
}