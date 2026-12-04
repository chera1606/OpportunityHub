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
      skills: [],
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
        skillsJson: '["Python","Next.js"]',
        updatedAt: now,
      },
    ]);

    const updated = await updateProfileForUser("user_1", {
      name: "Chera Updated",
      graduationYear: 2028,
      educationLevel: "Master's",
      targetRole: "  AI Systems Engineer ",
      skills: ["Python", "python", "Next.js"],
    });

    expect(updated.skills).toEqual(["Python", "Next.js"]);
    expect(toFastApiCandidatePayload(updated)).toEqual({
      name: "Chera Updated",
      graduation_year: 2028,
      skills: ["Python", "Next.js"],
      education_level: "Master's",
      target_role: "AI Systems Engineer",
    });

    expect(
      toFastApiCandidatePayload({ ...updated, targetRole: "   " }).target_role
    ).toBeNull();
  });
});
