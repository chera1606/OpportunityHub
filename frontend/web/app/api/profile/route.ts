import { NextResponse } from "next/server";
import { errorResponse, readJsonBody, requireAuth } from "@/lib/http";
import {
    getProfileForUser,
    updateProfileForUser,
    type UpdateProfileInput,
} from "@/lib/services/profile-service";

export async function GET(request: Request) {
    try {
        const session = await requireAuth(request);
        const profile = await getProfileForUser(session.user.id);
        return NextResponse.json({ profile });
    } catch (error) {
        return errorResponse(error);
    }
}

export async function PUT(request: Request) {
    try {
        const session = await requireAuth(request);
        const body = await readJsonBody<UpdateProfileInput>(request);
        const profile = await updateProfileForUser(session.user.id, body);
        return NextResponse.json({ profile });
    } catch (error) {
        return errorResponse(error);
    }
}