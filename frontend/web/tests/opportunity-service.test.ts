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

const mockSourceService = vi.hoisted(() => ({
  listSourcesForUser: vi.fn(),
}));

const mockAiClient = vi.hoisted(() => ({
  collectOpportunities: vi.fn(),
  discoverOpportunities: vi.fn(),
  listIndexedOpportunities: vi.fn(),
  analyzeOpportunity: vi.fn(),
  prepareApplicationPack: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/services/profile-service", () => mockProfileService);
vi.mock("@/lib/services/source-service", () => mockSourceService);
vi.mock("@/lib/ai-client", () => mockAiClient);

import {
  analyzeForUser,
  collectForUser,
  deleteSavedOpportunity,
  discoverForUser,
  prepareSavedOpportunity,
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

  it("forwards enabled user sources, RSS feeds, and clamps limitPerSource and topK", async () => {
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
    mockSourceService.listSourcesForUser.mockResolvedValue([
      { id: "1", key: "remotive", name: "Remotive", kind: "builtin", url: "", enabled: true, updatedAt: "" },
      { id: "2", key: "arbeitnow", name: "Arbeitnow", kind: "builtin", url: "", enabled: false, updatedAt: "" },
      { id: "3", key: "custom-1", name: "Uni Feed", kind: "rss", url: "https://uni.example.edu/rss", enabled: true, updatedAt: "" },
    ]);
    mockAiClient.collectOpportunities.mockResolvedValue({ fetched_count: 2 });
    mockAiClient.discoverOpportunities.mockResolvedValue({ recommendations: [] });

    await collectForUser("user_1", 99, ["  https://example.com/rss  ", "   "]);
    expect(mockAiClient.collectOpportunities).toHaveBeenCalledWith(
      expect.objectContaining({ target_role: "Backend Engineer" }),
      10,
      ["https://uni.example.edu/rss", "https://example.com/rss"],
      ["remotive"]
    );

    await discoverForUser("user_1", 0);
    expect(mockAiClient.discoverOpportunities).toHaveBeenCalledWith(
      expect.objectContaining({ target_role: "Backend Engineer" }),
      1
    );
  });

  it("blocks collection when user disabled all job sources", async () => {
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
    mockSourceService.listSourcesForUser.mockResolvedValue([
      { id: "1", key: "remotive", name: "Remotive", kind: "builtin", url: "", enabled: false, updatedAt: "" },
    ]);

    await expect(collectForUser("user_1")).rejects.toMatchObject({
      status: 400,
      code: "NO_ACTIVE_SOURCES",
    });
  });

  it("validates analyzeForUser input and forwards URL/text with candidate profile", async () => {
    await expect(analyzeForUser("user_1", {})).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });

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
    mockAiClient.analyzeOpportunity.mockResolvedValue({ is_opportunity: true });

    await analyzeForUser("user_1", {
      url: "https://t.me/s/afriwork_channel/10",
      saveToIndex: true,
    });

    expect(mockAiClient.analyzeOpportunity).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://t.me/s/afriwork_channel/10",
        raw_text: null,
        save_to_index: true,
      })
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
      sourceName: "remotive",
      descriptionSummary: "Build APIs.",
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

  it("validates submission tracker fields, auto-sets submittedAt, and serializes checklist", async () => {
    mockPrisma.savedOpportunity.findFirst.mockResolvedValue({
      id: "saved_1",
      userId: "user_1",
      title: "Backend Intern",
      organization: "Acme",
      status: "Ready",
      notes: "",
      deadline: "2026-12-10",
      applicationUrl: null,
      submissionChannel: "web_form",
      submittedAt: null,
      outcomeStage: "Pending",
      checklistJson: "[]",
    });

    await expect(
      updateSavedOpportunity("user_1", "saved_1", {
        submissionChannel: "carrier_pigeon",
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      updateSavedOpportunity("user_1", "saved_1", {
        applicationUrl: "javascript:alert(1)",
      })
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    mockPrisma.savedOpportunity.update.mockImplementation(async ({ data }) => ({
      id: "saved_1",
      userId: "user_1",
      title: "Backend Intern",
      organization: "Acme",
      opportunityType: "Internship",
      deadline: data.deadline,
      sourceUrl: null,
      sourceName: null,
      descriptionSummary: null,
      fitScore: null,
      eligibilityStatus: null,
      rationale: null,
      status: data.status,
      notes: data.notes,
      applicationUrl: data.applicationUrl,
      submissionChannel: data.submissionChannel,
      submittedAt: data.submittedAt,
      outcomeStage: data.outcomeStage,
      checklistJson: data.checklistJson,
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      updatedAt: new Date("2026-12-05T10:00:00.000Z"),
    }));

    const result = await updateSavedOpportunity("user_1", "saved_1", {
      status: "Submitted",
      submissionChannel: "email",
      applicationUrl: "mailto:jobs@acme.example",
      checklist: [{ id: "cv", label: "Attach tailored CV", done: true }],
    });

    expect(result.status).toBe("Submitted");
    expect(result.outcomeStage).toBe("Applied");
    expect(result.submittedAt).toBeTruthy();
    expect(result.submissionChannel).toBe("email");
    expect(result.checklist).toEqual([
      { id: "cv", label: "Attach tailored CV", done: true },
    ]);
  });

  it("computes deterministic deadline urgency and ignores Submitted items", async () => {
    const { countUrgentDeadlines, getDeadlineSummary } = await import(
      "@/lib/deadline-utils"
    );
    const nowMs = Date.parse("2026-12-05T00:00:00.000Z");

    expect(getDeadlineSummary("2026-12-03", "Ready", nowMs).urgency).toBe(
      "overdue"
    );
    expect(getDeadlineSummary("2026-12-08", "Discovered", nowMs).urgency).toBe(
      "urgent"
    );
    expect(getDeadlineSummary("2026-12-20", "Discovered", nowMs).urgency).toBe(
      "upcoming"
    );
    expect(getDeadlineSummary("2026-12-03", "Submitted", nowMs).urgency).toBe(
      "upcoming"
    );

    expect(
      countUrgentDeadlines(
        [
          { status: "Ready", deadline: "2026-12-07" },
          { status: "Discovered", deadline: "2026-12-01" },
          { status: "Submitted", deadline: "2026-12-06" },
          { status: "Discovered", deadline: "2026-12-25" },
        ],
        nowMs
      )
    ).toBe(2);
  });

  it("prepares an on-demand application pack, infers mailto target, and merges checklist steps", async () => {
    mockPrisma.savedOpportunity.findFirst.mockResolvedValue({
      id: "saved_prep",
      userId: "user_1",
      title: "Backend Intern",
      organization: "Meridian Cloud",
      opportunityType: "Internship",
      deadline: "2026-12-15",
      sourceUrl: "https://meridian.example/jobs/1",
      sourceName: "remotive",
      descriptionSummary: "Send CV to careers@meridian.example",
      fitScore: 0.9,
      eligibilityStatus: "eligible",
      rationale: null,
      status: "Discovered",
      notes: "",
      applicationUrl: null,
      submissionChannel: "web_form",
      submittedAt: null,
      outcomeStage: "Pending",
      checklistJson: JSON.stringify([
        { id: "c1", label: "Review CV", done: true },
      ]),
      prepPackJson: null,
      prepGeneratedAt: null,
    });
    mockProfileService.getProfileForUser.mockResolvedValue({
      userId: "user_1",
      name: "Chera",
      email: "chera@example.com",
      graduationYear: 2027,
      educationLevel: "Undergraduate",
      targetRole: "Backend Engineer",
      skills: ["Python", "SQL"],
      updatedAt: "2026-12-04T12:00:00.000Z",
    });
    mockAiClient.prepareApplicationPack.mockResolvedValue({
      detected_channel: "email",
      submission_target: "careers@meridian.example",
      inspection_note: "Inspected live posting.",
      action_steps: ["Review CV", "Email tailored cover note with CV attached"],
      draft_kind: "email",
      email_subject: "Backend Intern Application - Chera",
      draft_text: "Dear Hiring Team...",
      form_qa: [],
      missing_info_warnings: ["Attach PDF transcript."],
    });
    mockPrisma.savedOpportunity.update.mockImplementation(async ({ data }) => ({
      id: "saved_prep",
      userId: "user_1",
      title: "Backend Intern",
      organization: "Meridian Cloud",
      opportunityType: "Internship",
      deadline: "2026-12-15",
      sourceUrl: "https://meridian.example/jobs/1",
      sourceName: "remotive",
      descriptionSummary: "Send CV to careers@meridian.example",
      fitScore: 0.9,
      eligibilityStatus: "eligible",
      rationale: null,
      status: "Discovered",
      notes: "",
      applicationUrl: data.applicationUrl,
      submissionChannel: data.submissionChannel,
      submittedAt: null,
      outcomeStage: "Pending",
      checklistJson: data.checklistJson,
      prepPackJson: data.prepPackJson,
      prepGeneratedAt: data.prepGeneratedAt,
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      updatedAt: new Date("2026-12-05T10:30:00.000Z"),
    }));

    const item = await prepareSavedOpportunity("user_1", "saved_prep", {});
    expect(item.submissionChannel).toBe("email");
    expect(item.applicationUrl).toBe("mailto:careers@meridian.example");
    expect(item.checklist.map((c) => c.label)).toEqual([
      "Review CV",
      "Email tailored cover note with CV attached",
    ]);
    expect(item.prepPack?.email_subject).toBe(
      "Backend Intern Application - Chera"
    );

    mockPrisma.savedOpportunity.findFirst.mockResolvedValue({
      id: "saved_prep",
      userId: "user_1",
      title: "Backend Intern",
      organization: "Meridian Cloud",
      status: "Discovered",
      notes: "",
      deadline: "2026-12-15",
      applicationUrl: "mailto:careers@meridian.example",
      submissionChannel: "email",
      submittedAt: null,
      outcomeStage: "Pending",
      checklistJson: "[]",
      prepPackJson: JSON.stringify(item.prepPack),
      prepGeneratedAt: new Date(),
      prepApproved: false,
      prepApprovedAt: null,
    });
    mockPrisma.savedOpportunity.update.mockImplementation(async ({ data }) => ({
      id: "saved_prep",
      userId: "user_1",
      title: "Backend Intern",
      organization: "Meridian Cloud",
      opportunityType: "Internship",
      deadline: "2026-12-15",
      sourceUrl: null,
      sourceName: null,
      descriptionSummary: null,
      fitScore: null,
      eligibilityStatus: null,
      rationale: null,
      status: data.status,
      notes: data.notes,
      applicationUrl: data.applicationUrl,
      submissionChannel: data.submissionChannel,
      submittedAt: data.submittedAt,
      outcomeStage: data.outcomeStage,
      checklistJson: data.checklistJson,
      prepPackJson: data.prepPackJson,
      prepGeneratedAt: new Date(),
      prepApproved: data.prepApproved,
      prepApprovedAt: data.prepApprovedAt,
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      updatedAt: new Date("2026-12-05T11:30:00.000Z"),
    }));

    const approved = await updateSavedOpportunity("user_1", "saved_prep", {
      status: "Ready",
      prepApproved: true,
    });
    expect(approved.status).toBe("Ready");
    expect(approved.prepApproved).toBe(true);
    expect(approved.prepApprovedAt).toBeTruthy();
  });
});
