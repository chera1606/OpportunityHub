import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/http";
import type { CandidateProfilePayload } from "@/lib/types/ai";

export interface CandidateProfileDto {
    userId: string;
    name: string;
    email: string;
    graduationYear: number;
    educationLevel: string;
    targetRole: string;
    skills: string[];
    updatedAt: string;
}

export interface UpdateProfileInput {
    name?: string;
    graduationYear?: number;
    educationLevel?: string;
    targetRole?: string;
    skills?: string[];
}

function parseSkillsJson(skillsJson: string): string[] {
    try {
        const parsed: unknown = JSON.parse(skillsJson);
        if (!Array.isArray(parsed)) {
            return [];
        }
        return parsed.filter((item): item is string => typeof item === "string");
    } catch {
        return [];
    }
}

export function normalizeSkills(skills: unknown): string[] {
    if (!Array.isArray(skills)) {
        throw new ServiceError(400, "skills must be an array of strings.", "VALIDATION_ERROR");
    }

    const seen = new Set<string>();
    const cleaned: string[] = [];

    for (const item of skills) {
        if (typeof item !== "string") {
            continue;
        }
        const trimmed = item.trim();
        const key = trimmed.toLowerCase();
        if (trimmed && !seen.has(key)) {
            seen.add(key);
            cleaned.push(trimmed);
        }
    }

    return cleaned;
}

export async function getProfileForUser(userId: string): Promise<CandidateProfileDto> {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            name: true,
            email: true,
            profile: true,
        },
    });

    if (!user) {
        throw new ServiceError(404, "User not found.", "NOT_FOUND");
    }

    const profile =
        user.profile ??
        (await prisma.candidateProfile.create({
            data: { userId: user.id },
        }));

    return {
        userId: user.id,
        name: user.name,
        email: user.email,
        graduationYear: profile.graduationYear,
        educationLevel: profile.educationLevel,
        targetRole: profile.targetRole,
        skills: parseSkillsJson(profile.skillsJson),
        updatedAt: profile.updatedAt.toISOString(),
    };
}

export async function updateProfileForUser(
    userId: string,
    input: UpdateProfileInput
): Promise<CandidateProfileDto> {
    const current = await getProfileForUser(userId);

    const nextName =
        input.name !== undefined ? input.name.trim() : current.name;
    if (!nextName) {
        throw new ServiceError(400, "Name cannot be empty.", "VALIDATION_ERROR");
    }

    let nextGradYear = current.graduationYear;
    if (input.graduationYear !== undefined) {
        if (
            typeof input.graduationYear !== "number" ||
            !Number.isInteger(input.graduationYear) ||
            input.graduationYear < 1990 ||
            input.graduationYear > 2040
        ) {
            throw new ServiceError(
                400,
                "graduationYear must be an integer between 1990 and 2040.",
                "VALIDATION_ERROR"
            );
        }
        nextGradYear = input.graduationYear;
    }

    const nextEducation =
        input.educationLevel !== undefined
            ? input.educationLevel.trim()
            : current.educationLevel;
    if (!nextEducation) {
        throw new ServiceError(400, "educationLevel cannot be empty.", "VALIDATION_ERROR");
    }

    const nextTargetRole =
        input.targetRole !== undefined ? input.targetRole.trim() : current.targetRole;

    const nextSkills =
        input.skills !== undefined ? normalizeSkills(input.skills) : current.skills;

    const [, updatedProfile] = await prisma.$transaction([
        prisma.user.update({
            where: { id: userId },
            data: { name: nextName },
        }),
        prisma.candidateProfile.upsert({
            where: { userId },
            create: {
                userId,
                graduationYear: nextGradYear,
                educationLevel: nextEducation,
                targetRole: nextTargetRole,
                skillsJson: JSON.stringify(nextSkills),
            },
            update: {
                graduationYear: nextGradYear,
                educationLevel: nextEducation,
                targetRole: nextTargetRole,
                skillsJson: JSON.stringify(nextSkills),
            },
        }),
    ]);

    return {
        userId,
        name: nextName,
        email: current.email,
        graduationYear: updatedProfile.graduationYear,
        educationLevel: updatedProfile.educationLevel,
        targetRole: updatedProfile.targetRole,
        skills: parseSkillsJson(updatedProfile.skillsJson),
        updatedAt: updatedProfile.updatedAt.toISOString(),
    };
}

export function toFastApiCandidatePayload(
    profile: CandidateProfileDto
): CandidateProfilePayload {
    return {
        name: profile.name,
        graduation_year: profile.graduationYear,
        skills: profile.skills,
        education_level: profile.educationLevel,
        target_role: profile.targetRole.trim() || null,
    };
}