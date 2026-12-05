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
  location: string;
  skills: string[];
  githubUrl: string | null;
  linkedinUrl: string | null;
  cvFileName: string | null;
  cvText: string;
  updatedAt: string;
}

export interface UpdateProfileInput {
  name?: string;
  graduationYear?: number;
  educationLevel?: string;
  targetRole?: string;
  location?: string;
  skills?: string[];
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  cvFileName?: string | null;
  cvText?: string;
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

function sanitizeHttpUrl(
  value: unknown,
  fieldLabel: string
): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "string") {
    throw new ServiceError(
      400,
      `${fieldLabel} must be a URL string.`,
      "VALIDATION_ERROR"
    );
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new ServiceError(
      400,
      `${fieldLabel} must start with http:// or https://.`,
      "VALIDATION_ERROR"
    );
  }
  return trimmed;
}

export function normalizeSkills(skills: unknown): string[] {
  if (!Array.isArray(skills)) {
    throw new ServiceError(
      400,
      "skills must be an array of strings.",
      "VALIDATION_ERROR"
    );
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

export async function getProfileForUser(
  userId: string
): Promise<CandidateProfileDto> {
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
    location: profile.location ?? "",
    skills: parseSkillsJson(profile.skillsJson),
    githubUrl: profile.githubUrl ?? null,
    linkedinUrl: profile.linkedinUrl ?? null,
    cvFileName: profile.cvFileName ?? null,
    cvText: profile.cvText ?? "",
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export async function updateProfileForUser(
  userId: string,
  input: UpdateProfileInput
): Promise<CandidateProfileDto> {
  const current = await getProfileForUser(userId);

  const nextName = input.name !== undefined ? input.name.trim() : current.name;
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
    throw new ServiceError(
      400,
      "educationLevel cannot be empty.",
      "VALIDATION_ERROR"
    );
  }

  const nextTargetRole =
    input.targetRole !== undefined
      ? input.targetRole.trim()
      : current.targetRole;
  const nextLocation =
    input.location !== undefined
      ? input.location.trim().slice(0, 120)
      : current.location;

  const nextSkills =
    input.skills !== undefined ? normalizeSkills(input.skills) : current.skills;

  const nextGithubUrl =
    input.githubUrl !== undefined
      ? sanitizeHttpUrl(input.githubUrl, "githubUrl")
      : current.githubUrl;
  const nextLinkedinUrl =
    input.linkedinUrl !== undefined
      ? sanitizeHttpUrl(input.linkedinUrl, "linkedinUrl")
      : current.linkedinUrl;
  const nextCvFileName =
    input.cvFileName !== undefined
      ? input.cvFileName?.trim() || null
      : current.cvFileName;
  const nextCvText =
    input.cvText !== undefined
      ? String(input.cvText).slice(0, 12000)
      : current.cvText;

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
        location: nextLocation,
        skillsJson: JSON.stringify(nextSkills),
        githubUrl: nextGithubUrl,
        linkedinUrl: nextLinkedinUrl,
        cvFileName: nextCvFileName,
        cvText: nextCvText,
      },
      update: {
        graduationYear: nextGradYear,
        educationLevel: nextEducation,
        targetRole: nextTargetRole,
        location: nextLocation,
        skillsJson: JSON.stringify(nextSkills),
        githubUrl: nextGithubUrl,
        linkedinUrl: nextLinkedinUrl,
        cvFileName: nextCvFileName,
        cvText: nextCvText,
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
    location: updatedProfile.location ?? "",
    skills: parseSkillsJson(updatedProfile.skillsJson),
    githubUrl: updatedProfile.githubUrl ?? null,
    linkedinUrl: updatedProfile.linkedinUrl ?? null,
    cvFileName: updatedProfile.cvFileName ?? null,
    cvText: updatedProfile.cvText ?? "",
    updatedAt: updatedProfile.updatedAt.toISOString(),
  };
}

export function toFastApiCandidatePayload(
  profile: CandidateProfileDto
): CandidateProfilePayload {
  return {
    name: profile.name,
    ...(profile.email ? { email: profile.email } : {}),
    ...(profile.location?.trim() ? { location: profile.location.trim() } : {}),
    graduation_year: profile.graduationYear,
    skills: profile.skills,
    education_level: profile.educationLevel,
    target_role: profile.targetRole.trim() || null,
    ...(profile.githubUrl ? { github_url: profile.githubUrl } : {}),
    ...(profile.linkedinUrl ? { linkedin_url: profile.linkedinUrl } : {}),
    ...(profile.cvFileName ? { cv_filename: profile.cvFileName } : {}),
    ...(profile.cvText?.trim() ? { cv_summary: profile.cvText.trim() } : {}),
  };
}
