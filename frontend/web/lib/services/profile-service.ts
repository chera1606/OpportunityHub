import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/http";
import type {
  CandidateProfilePayload,
  EducationRecord,
  ExperienceRecord,
  ProfileFieldMetadata,
  ProjectRecord,
  VerificationStatus,
  WorkAuthType,
  WorkAuthorizationRecord,
} from "@/lib/types/ai";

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
  experienceYears: number | null;
  workAuthorizations: WorkAuthorizationRecord[];
  languages: string[];
  certifications: string[];
  educationRecords: EducationRecord[];
  experienceRecords: ExperienceRecord[];
  projectRecords: ProjectRecord[];
  achievements: string[];
  fieldMetadata: Record<string, ProfileFieldMetadata>;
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
  experienceYears?: number | null;
  workAuthorizations?: WorkAuthorizationRecord[];
  languages?: string[];
  certifications?: string[];
  educationRecords?: EducationRecord[];
  experienceRecords?: ExperienceRecord[];
  projectRecords?: ProjectRecord[];
  achievements?: string[];
}

const VALID_WORK_AUTH_TYPES: readonly WorkAuthType[] = [
  "citizen_or_pr",
  "work_permit",
  "student_visa_work",
  "remote_contractor",
  "needs_sponsorship",
  "unknown",
];

const VALID_VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  "verified",
  "user_confirmed",
  "document_extracted",
  "user_provided",
  "unverified",
  "rejected",
];

function parseObjectArrayJson<T>(rawJson: string | null | undefined): T[] {
  if (!rawJson) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is T => Boolean(item) && typeof item === "object");
  } catch {
    return [];
  }
}

function parseStringArrayJson(rawJson: string | null | undefined): string[] {
  if (!rawJson) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

function parseWorkAuthsJson(rawJson: string | null | undefined): WorkAuthorizationRecord[] {
  if (!rawJson) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is WorkAuthorizationRecord =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as WorkAuthorizationRecord).region === "string" &&
        typeof (item as WorkAuthorizationRecord).authorization_type === "string" &&
        typeof (item as WorkAuthorizationRecord).requires_sponsorship === "boolean"
    );
  } catch {
    return [];
  }
}

function parseFieldMetadataJson(
  rawJson: string | null | undefined
): Record<string, ProfileFieldMetadata> {
  if (!rawJson) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const cleaned: Record<string, ProfileFieldMetadata> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const meta = val as ProfileFieldMetadata;
        cleaned[key] = {
          verification_status: VALID_VERIFICATION_STATUSES.includes(meta.verification_status)
            ? meta.verification_status
            : "user_provided",
          updated_at: meta.updated_at ?? null,
          confirmed_at: meta.confirmed_at ?? null,
          verified_at: meta.verified_at ?? null,
          verification_method: meta.verification_method ?? null,
          verifier: meta.verifier ?? null,
          source_document_id: meta.source_document_id ?? null,
          ...(typeof meta.freshness_days === "number"
            ? { freshness_days: meta.freshness_days }
            : {}),
        };
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function normalizeWorkAuthorizations(
  input: unknown,
  nowIso: string
): WorkAuthorizationRecord[] {
  if (!Array.isArray(input)) {
    throw new ServiceError(
      400,
      "workAuthorizations must be an array of authorization records.",
      "VALIDATION_ERROR"
    );
  }
  return input.slice(0, 15).map((entry) => {
    if (!entry || typeof entry !== "object") {
      throw new ServiceError(
        400,
        "Each work authorization record must be an object.",
        "VALIDATION_ERROR"
      );
    }
    const record = entry as Partial<WorkAuthorizationRecord>;
    const region = typeof record.region === "string" ? record.region.trim() : "";
    if (!region) {
      throw new ServiceError(
        400,
        "Work authorization region cannot be empty.",
        "VALIDATION_ERROR"
      );
    }
    const authType: WorkAuthType = VALID_WORK_AUTH_TYPES.includes(
      record.authorization_type as WorkAuthType
    )
      ? (record.authorization_type as WorkAuthType)
      : "unknown";
    const verificationStatus: VerificationStatus = VALID_VERIFICATION_STATUSES.includes(
      record.verification_status as VerificationStatus
    )
      ? (record.verification_status as VerificationStatus)
      : "user_provided";
    return {
      region: region.slice(0, 80),
      authorization_type: authType,
      requires_sponsorship: Boolean(record.requires_sponsorship),
      verification_status: verificationStatus,
      updated_at: record.updated_at ?? nowIso,
    };
  });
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

export function normalizeStringList(items: unknown, fieldName: string): string[] {
  if (!Array.isArray(items)) {
    throw new ServiceError(
      400,
      `${fieldName} must be an array of strings.`,
      "VALIDATION_ERROR"
    );
  }

  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of items) {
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

export function normalizeSkills(skills: unknown): string[] {
  return normalizeStringList(skills, "skills");
}

function mapProfileRowToDto(
  user: { id: string; name: string; email: string },
  profile: {
    graduationYear: number;
    educationLevel: string;
    targetRole: string;
    location?: string | null;
    skillsJson: string;
    githubUrl?: string | null;
    linkedinUrl?: string | null;
    cvFileName?: string | null;
    cvText?: string | null;
    experienceYears?: number | null;
    workAuthorizationsJson?: string | null;
    languagesJson?: string | null;
    certificationsJson?: string | null;
    educationRecordsJson?: string | null;
    experienceRecordsJson?: string | null;
    projectRecordsJson?: string | null;
    achievementRecordsJson?: string | null;
    fieldMetadataJson?: string | null;
    updatedAt: Date;
  }
): CandidateProfileDto {
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    graduationYear: profile.graduationYear,
    educationLevel: profile.educationLevel,
    targetRole: profile.targetRole,
    location: profile.location ?? "",
    skills: parseStringArrayJson(profile.skillsJson),
    githubUrl: profile.githubUrl ?? null,
    linkedinUrl: profile.linkedinUrl ?? null,
    cvFileName: profile.cvFileName ?? null,
    cvText: profile.cvText ?? "",
    experienceYears:
      typeof profile.experienceYears === "number" ? profile.experienceYears : null,
    workAuthorizations: parseWorkAuthsJson(profile.workAuthorizationsJson),
    languages: parseStringArrayJson(profile.languagesJson),
    certifications: parseStringArrayJson(profile.certificationsJson),
    educationRecords: parseObjectArrayJson<EducationRecord>(profile.educationRecordsJson),
    experienceRecords: parseObjectArrayJson<ExperienceRecord>(profile.experienceRecordsJson),
    projectRecords: parseObjectArrayJson<ProjectRecord>(profile.projectRecordsJson),
    achievements: parseStringArrayJson(profile.achievementRecordsJson),
    fieldMetadata: parseFieldMetadataJson(profile.fieldMetadataJson),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export const getProfileForUser = cache(async function getProfileForUser(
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

  return mapProfileRowToDto(user, profile);
});

export async function updateProfileForUser(
  userId: string,
  input: UpdateProfileInput
): Promise<CandidateProfileDto> {
  const current = await getProfileForUser(userId);
  const nowIso = new Date().toISOString();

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

  let nextExperienceYears = current.experienceYears;
  if (input.experienceYears !== undefined) {
    if (input.experienceYears === null) {
      nextExperienceYears = null;
    } else if (
      typeof input.experienceYears !== "number" ||
      Number.isNaN(input.experienceYears) ||
      input.experienceYears < 0 ||
      input.experienceYears > 60
    ) {
      throw new ServiceError(
        400,
        "experienceYears must be between 0 and 60.",
        "VALIDATION_ERROR"
      );
    } else {
      nextExperienceYears = Math.round(input.experienceYears * 10) / 10;
    }
  }

  const nextWorkAuths =
    input.workAuthorizations !== undefined
      ? normalizeWorkAuthorizations(input.workAuthorizations, nowIso)
      : current.workAuthorizations;

  const nextLanguages =
    input.languages !== undefined
      ? normalizeStringList(input.languages, "languages")
      : current.languages;

  const nextCertifications =
    input.certifications !== undefined
      ? normalizeStringList(input.certifications, "certifications")
      : current.certifications;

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

  // Per-field freshness tracking: only refresh timestamps on fields that actually changed
  const nextFieldMetadata: Record<string, ProfileFieldMetadata> = {
    ...current.fieldMetadata,
  };
  const fieldDiffs: Array<[string, unknown, unknown]> = [
    ["graduation_year", current.graduationYear, nextGradYear],
    ["education_level", current.educationLevel, nextEducation],
    ["target_role", current.targetRole, nextTargetRole],
    ["location", current.location, nextLocation],
    ["skills", current.skills, nextSkills],
    ["experience_years", current.experienceYears, nextExperienceYears],
    ["work_authorizations", current.workAuthorizations, nextWorkAuths],
    ["languages", current.languages, nextLanguages],
    ["certifications", current.certifications, nextCertifications],
  ];

  for (const [key, prevVal, nextVal] of fieldDiffs) {
    const changed = JSON.stringify(prevVal) !== JSON.stringify(nextVal);
    if (changed) {
      const existingMeta = nextFieldMetadata[key];
      nextFieldMetadata[key] = {
        verification_status: "user_provided",
        updated_at: nowIso,
        verified_at: existingMeta?.verified_at ?? null,
        ...(existingMeta?.freshness_days !== undefined
          ? { freshness_days: existingMeta.freshness_days }
          : {}),
      };
    }
  }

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
        experienceYears: nextExperienceYears,
        workAuthorizationsJson: JSON.stringify(nextWorkAuths),
        languagesJson: JSON.stringify(nextLanguages),
        certificationsJson: JSON.stringify(nextCertifications),
        fieldMetadataJson: JSON.stringify(nextFieldMetadata),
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
        experienceYears: nextExperienceYears,
        workAuthorizationsJson: JSON.stringify(nextWorkAuths),
        languagesJson: JSON.stringify(nextLanguages),
        certificationsJson: JSON.stringify(nextCertifications),
        fieldMetadataJson: JSON.stringify(nextFieldMetadata),
      },
    }),
  ]);

  return mapProfileRowToDto(
    { id: userId, name: nextName, email: current.email },
    updatedProfile
  );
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
    ...(profile.experienceYears !== null && profile.experienceYears !== undefined
      ? { experience_years: profile.experienceYears }
      : {}),
    ...(profile.workAuthorizations.length > 0
      ? { work_authorizations: profile.workAuthorizations }
      : {}),
    ...(profile.languages.length > 0 ? { languages: profile.languages } : {}),
    ...(profile.certifications.length > 0
      ? { certifications: profile.certifications }
      : {}),
    ...(profile.educationRecords.length > 0
      ? { education_records: profile.educationRecords }
      : {}),
    ...(profile.experienceRecords.length > 0
      ? { experience_records: profile.experienceRecords }
      : {}),
    ...(profile.projectRecords.length > 0
      ? { project_records: profile.projectRecords }
      : {}),
    ...(profile.achievements.length > 0
      ? { achievements: profile.achievements }
      : {}),
    ...(Object.keys(profile.fieldMetadata).length > 0
      ? { field_metadata: profile.fieldMetadata }
      : {}),
    profile_updated_at: profile.updatedAt,
  };
}
