import { readJsonBody, errorResponse } from "@/lib/http";
import { registerUser, type RegisterInput } from "@/lib/services/auth-service";
import { buildAuthResponse } from "@/lib/auth/cookies";

export async function POST(request: Request) {
    try {
        const body = await readJsonBody<RegisterInput>(request);
        const result = await registerUser(body);
        return buildAuthResponse(result, 201, request);
    } catch (error) {
        return errorResponse(error);
    }
}