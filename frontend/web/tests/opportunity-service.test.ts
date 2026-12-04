import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  savedOpportunity: {
    findMany: vi.fn(),
    upsert: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
}));

const mockProfileService = vi.hoisted(() => ({
  getProfileForUser: vi.fn(),
  toFastApiCandidatePayload: vi.fn((profile) => ({
    name: profile.name,
    graduation_year: profile.graduationYear,
    skills: profile.skills,
    education_level: profile.educationLevel,
    target_role: profile.targetRole || null,
  })),
}));

const mockAiClient = vi.hoisted(() => ({
  collectOpportunities: vi.fn(),
  discoverOpportunities: vi.fn(),
  listIndexedOpportunities: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/services/profile-service", () => mockProfileService);
vi.mock("@/lib/ai-client", () => mockAiClient);

import {
  collectForUser,
  deleteSavedOpportunity,
  discoverForUser,
  saveOpportunityForUser,
  updateSavedOpportunity,
} from "@/lib/services/opportunity-service";

describe("opportunity-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks AI collection when profile has neither targetRole nor skills", async () => {
    mockProfileService.getProfileForUser.mockResolvedValue({
      userId: "user_1",
      name: "Chera",
      email: "chera@example.com",
      graduationYear: 2027,
      educationLevel: "Undergraduate",
      targetRole: "   ",
      skills: [],
      updatedAt: "2026-12-04T12:00:00.000Z",
    });

    await expect(collectForUser("user_1")).rejects.toMatchObject({
      status: 400,
      code: "PROFILE_INCOMPLETE",
    });
    expect(mockAiClient.collectOpportunities).not.toHaveBeenCalled();
  });

  it("clamps limitPerSource and topK and filters empty RSS feed URLs", async () => {
    mockProfileService.getProfileForUser.mockResolvedValue({
      userId: "user_1",
      name: "Chera",
      email: "chera@example.com",
      graduationYear: 2027,
      educationLevel: "Undergraduate",
      targetRole: "Backend Engineer",
      skills: ["Python"],
      updatedAt: "2026-12-04T12:00:00.000Z",
    });
    mockAiClient.collectOpportunities.mockResolvedValue({ fetched_count: 2 });
    mockAiClient.discoverOpportunities.mockResolvedValue({ recommendations: [] });

    await collectForUser("user_1", 99, ["  https://example.com/rss  ", "   "]);
    expect(mockAiClient.collectOpportunities).toHaveBeenCalledWith(
      expect.objectContaining({ target_role: "Backend Engineer" }),
      10,
      ["https://example.com/rss"]
    );

    await discoverForUser("user_1", 0);
    expect(mockAiClient.discoverOpportunities).toHaveBeenCalledWith(
      expect.objectContaining({ target_role: "Backend Engineer" }),
      1
    );
  });

  it("validates required fields and pipeline status before upserting saved opportunity", async () => {
    await expect(
      saveOpportunityForUser("user_1", { title: "", organization: "Acme" })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      saveOpportunityForUser("user_1", {
        title: "Intern",
        organization: "Acme",
        status: "Archived",
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    mockPrisma.savedOpportunity.upsert.mockResolvedValue({
      id: "saved_1",
      userId: "user_1",
      title: "Intern",
      organization: "Acme",
      status: "Discovered",
    });

    await saveOpportunityForUser("user_1", {
      title: " Intern ",
      organization: " Acme ",
      fitScore: 0.91,
    });

    expect(mockPrisma.savedOpportunity.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_title_organization: {
            userId: "user_1",
            title: "Intern",
            organization: "Acme",
          },
        },
      })
    );
  });

  it("enforces tenant isolation on update and delete", async () => {
    mockPrisma.savedOpportunity.findFirst.mockResolvedValue(null);
    await expect(
      updateSavedOpportunity("user_b", "saved_owned_by_a", { status: "Ready" })
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(mockPrisma.savedOpportunity.update).not.toHaveBeenCalled();

    mockPrisma.savedOpportunity.deleteMany.mockResolvedValue({ count: 0 });
    await expect(
      deleteSavedOpportunity("user_b", "saved_owned_by_a")
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });
});
