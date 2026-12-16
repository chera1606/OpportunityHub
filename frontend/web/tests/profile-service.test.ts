import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  candidateProfile: {
    create: vi.fn(),
    upsert: vi.fn(),
  },
  $transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import {
  getProfileForUser,
  normalizeSkills,
  toFastApiCandidatePayload,
  updateProfileForUser,
} from "@/lib/services/profile-service";

describe("profile-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("trims and deduplicates skills case-insensitively", () => {
    const cleaned = normalizeSkills([" Python ", "python", "", "  TypeScript", "SQL", "sql"]);
    expect(cleaned).toEqual(["Python", "TypeScript", "SQL"]);
  });

  it("throws 404 when loading profile for unknown user", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(getProfileForUser("missing_id")).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
  });

  it("auto-creates a default profile when user has no profile row yet", async () => {
    const now = new Date("2026-12-04T12:00:00.000Z");
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      name: "Chera",
      email: "chera@example.com",
      profile: null,
    });
    mockPrisma.candidateProfile.create.mockResolvedValue({
      graduationYear: 2027,
      educationLevel: "Undergraduate",
      targetRole: "",
      location: "",
      skillsJson: "[]",
      updatedAt: now,
    });

    const dto = await getProfileForUser("user_1");

    expect(mockPrisma.candidateProfile.create).toHaveBeenCalledWith({
      data: { userId: "user_1" },
    });
    expect(dto).toEqual({
      userId: "user_1",
      name: "Chera",
      email: "chera@example.com",
      graduationYear: 2027,
      educationLevel: "Undergraduate",
      targetRole: "",
      location: "",
      skills: [],
      githubUrl: null,
      linkedinUrl: null,
      cvFileName: null,
      cvText: "",
      experienceYears: null,
      workAuthorizations: [],
      languages: [],
      certifications: [],
      educationRecords: [],
      experienceRecords: [],
      projectRecords: [],
      achievements: [],
      fieldMetadata: {},
      updatedAt: now.toISOString(),
    });
  });

  it("rejects out-of-range or non-integer graduationYear", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      name: "Chera",
      email: "chera@example.com",
      profile: {
        graduationYear: 2027,
        educationLevel: "Undergraduate",
        targetRole: "Backend Engineer",
        skillsJson: '["Python"]',
        updatedAt: new Date("2026-12-04T12:00:00.000Z"),
      },
    });

    await expect(
      updateProfileForUser("user_1", { graduationYear: 1980 })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      updateProfileForUser("user_1", { graduationYear: 2027.5 })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it("updates user and profile inside a transaction and maps FastAPI payload", async () => {
    const now = new Date("2026-12-04T12:00:00.000Z");
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      name: "Chera",
      email: "chera@example.com",
      profile: {
        graduationYear: 2027,
        educationLevel: "Undergraduate",
        targetRole: "",
        skillsJson: "[]",
        updatedAt: now,
      },
    });
    mockPrisma.$transaction.mockResolvedValue([
      { id: "user_1" },
      {
        graduationYear: 2028,
        educationLevel: "Master's",
        targetRole: "AI Systems Engineer",
        location: "Addis Ababa, Ethiopia",
        skillsJson: '["Python","Next.js"]',
        githubUrl: "https://github.com/chera",
        linkedinUrl: null,
        cvFileName: "resume.txt",
        cvText: "Built FastAPI services.",
        updatedAt: now,
      },
    ]);

    const updated = await updateProfileForUser("user_1", {
      name: "Chera Updated",
      graduationYear: 2028,
      educationLevel: "Master's",
      targetRole: "  AI Systems Engineer ",
      location: "Addis Ababa, Ethiopia",
      skills: ["Python", "python", "Next.js"],
      githubUrl: "https://github.com/chera",
      cvFileName: "resume.txt",
      cvText: "Built FastAPI services.",
    });

    expect(updated.skills).toEqual(["Python", "Next.js"]);
    expect(toFastApiCandidatePayload(updated)).toEqual({
      name: "Chera Updated",
      email: "chera@example.com",
      location: "Addis Ababa, Ethiopia",
      graduation_year: 2028,
      skills: ["Python", "Next.js"],
      education_level: "Master's",
      target_role: "AI Systems Engineer",
      github_url: "https://github.com/chera",
      cv_filename: "resume.txt",
      cv_summary: "Built FastAPI services.",
      profile_updated_at: now.toISOString(),
    });

    expect(
      toFastApiCandidatePayload({ ...updated, targetRole: "   " }).target_role
    ).toBeNull();
  });

  it("preserves existing field_metadata timestamps for unchanged fields when skills update", async () => {
    const staleDate = "2026-01-01T00:00:00.000Z";
    const now = new Date("2026-12-05T12:00:00.000Z");
    const existingAuths = [
      {
        region: "United States",
        authorization_type: "citizen_or_pr",
        requires_sponsorship: false,
        verification_status: "user_provided",
        updated_at: staleDate,
      },
    ];
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      name: "Chera",
      email: "chera@example.com",
      profile: {
        graduationYear: 2027,
        educationLevel: "Undergraduate",
        targetRole: "Backend Intern",
        location: "United States",
        skillsJson: '["Python"]',
        experienceYears: 1,
        workAuthorizationsJson: JSON.stringify(existingAuths),
        languagesJson: '["English"]',
        certificationsJson: "[]",
        fieldMetadataJson: JSON.stringify({
          work_authorizations: {
            verification_status: "user_provided",
            updated_at: staleDate,
          },
        }),
        updatedAt: now,
      },
    });
    mockPrisma.$transaction.mockImplementation(async (ops: Promise<unknown>[]) =>
      Promise.all(ops)
    );
    mockPrisma.user.update.mockResolvedValue({ id: "user_1" });
    mockPrisma.candidateProfile.upsert.mockImplementation(
      async ({ update }: { update: Record<string, unknown> }) => ({
        ...update,
        updatedAt: now,
      })
    );

    const updated = await updateProfileForUser("user_1", {
      skills: ["Python", "TypeScript"],
    });

    expect(updated.fieldMetadata.skills?.updated_at).toBeDefined();
    expect(updated.fieldMetadata.skills?.updated_at).not.toBe(staleDate);
    expect(updated.fieldMetadata.work_authorizations?.updated_at).toBe(staleDate);
  });
});
