import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  savedOpportunity: {
    findMany: vi.fn(),
    upsert: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  eligibilityAssessmentRecord: {
    create: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
  },
  eligibilityOverrideEvent: {
    create: vi.fn(),
    findMany: vi.fn(),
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
  isTelegramChannelUrl: vi.fn((url: string) =>
    /^https?:\/\/(www\.)?(t\.me|telegram\.me)\/(s\/)?[A-Za-z0-9_]{3,}\/?$/i.test(
      url.trim()
    )
  ),
}));

const mockAiClient = vi.hoisted(() => ({
  collectOpportunities: vi.fn(),
  discoverOpportunities: vi.fn(),
  listIndexedOpportunities: vi.fn(),
  analyzeOpportunity: vi.fn(),
  assessOpportunity: vi.fn(),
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
  assessIndexedOpportunityForUser,
  collectForUser,
  deleteSavedOpportunity,
  discoverForUser,
  getCatalogRefreshStatus,
  listActiveOverrides,
  prepareSavedOpportunity,
  recordEligibilityOverride,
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
      ["remotive"],
      [],
      "user_1",
      []
    );

    await discoverForUser("user_1", 0);
    expect(mockAiClient.discoverOpportunities).toHaveBeenCalledWith(
      expect.objectContaining({ target_role: "Backend Engineer" }),
      1,
      "user_1"
    );

    mockSourceService.listSourcesForUser.mockResolvedValueOnce([
      { id: "1", key: "remotive", name: "Remotive", kind: "builtin", url: "", enabled: false, updatedAt: "" },
      { id: "4", key: "custom-tg", name: "Afriwork", kind: "telegram", url: "https://t.me/s/freelance_ethio", enabled: true, updatedAt: "" },
    ]);
    await collectForUser("user_1", 3);
    expect(mockAiClient.collectOpportunities).toHaveBeenLastCalledWith(
      expect.objectContaining({ target_role: "Backend Engineer" }),
      3,
      [],
      [],
      ["https://t.me/s/freelance_ethio"],
      "user_1",
      []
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

  it("persists eligibility assessment snapshots with schemaVersion and engineVersion during discovery", async () => {
    mockProfileService.getProfileForUser.mockResolvedValue({
      userId: "user_1",
      name: "Chera",
      email: "chera@example.com",
      graduationYear: 2027,
      educationLevel: "Undergraduate",
      targetRole: "Backend Engineer",
      skills: ["Python"],
      updatedAt: "2026-12-05T12:00:00.000Z",
    });
    mockAiClient.discoverOpportunities.mockResolvedValue({
      candidate_name: "Chera",
      summary: "Assessed 1 opportunity",
      trace: { user_query: "q", steps: [], final_answer: "done" },
      recommendations: [
        {
          opportunity_id: "opp_abc123",
          external_id: "rem-99",
          title: "Backend Intern",
          organization: "Acme",
          opportunity_type: "internship",
          is_remote: true,
          location: "Remote",
          mandatory_skills: ["Python"],
          preferred_skills: [],
          target_graduation_years: [2027],
          source_url: "https://acme.test/1",
          source_name: "remotive",
          description_summary: "API role",
          relevance_score: 0.85,
          deadline: null,
          deadline_status: "NO_DEADLINE",
          days_remaining: null,
          is_eligible: true,
          matched_skills: ["Python"],
          missing_skills: [],
          reasoning: "Eligible",
          eligibility: {
            outcome: "ELIGIBLE",
            assessment_completeness: "complete_structured",
            schema_version: 2,
            engine_version: "eligibility-engine-v1.0",
            summary: "Eligible",
            tier1_checks: [],
            tier2_checks: [],
            tier3_checks: [],
            blocking_reasons: [],
            confirmation_prompts: [],
            conflict_warnings: [],
            completeness_warnings: [],
            audit_trail: [],
          },
          fit: {
            score: 0.88,
            label: "High Alignment",
            components: {
              mandatory_skill_coverage: 1,
              preferred_skill_coverage: 1,
              semantic_similarity: 0.85,
              role_alignment: 0.9,
            },
            weights: {
              mandatory_skills: 0.45,
              preferred_skills: 0.2,
              semantic_similarity: 0.25,
              role_alignment: 0.1,
            },
            explanation: "Alignment index only.",
          },
        },
      ],
    });
    mockPrisma.eligibilityAssessmentRecord.create.mockResolvedValue({ id: "snap_1" });

    await discoverForUser("user_1", 3);

    expect(mockPrisma.eligibilityAssessmentRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user_1",
        opportunityId: "opp_abc123",
        outcome: "ELIGIBLE",
        schemaVersion: 2,
        engineVersion: "eligibility-engine-v1.0",
        fitScore: 0.88,
      }),
    });
  });

  it("maintains append-only eligibility override audit history and reduces active overrides per user", async () => {
    const createdAt = new Date("2026-12-05T12:10:00.000Z");
    mockPrisma.eligibilityOverrideEvent.create.mockResolvedValue({
      id: "ovr_2",
      userId: "user_1",
      opportunityId: "opp_restricted",
      title: "Senior Cloud Intern",
      organization: "CloudCo",
      originalOutcome: "NOT_ELIGIBLE",
      action: "OVERRIDE_SHOW",
      reason: "Checking details anyway",
      createdAt,
    });

    const event = await recordEligibilityOverride("user_1", {
      opportunityId: "opp_restricted",
      title: "Senior Cloud Intern",
      organization: "CloudCo",
      originalOutcome: "NOT_ELIGIBLE",
      action: "OVERRIDE_SHOW",
      reason: "Checking details anyway",
    });
    expect(event.action).toBe("OVERRIDE_SHOW");

    mockPrisma.eligibilityOverrideEvent.findMany.mockResolvedValue([
      {
        id: "ovr_3",
        userId: "user_1",
        opportunityId: "opp_revoked",
        title: "Old Role",
        organization: "CoA",
        originalOutcome: "NOT_ELIGIBLE",
        action: "REVOKE_OVERRIDE",
        reason: "",
        createdAt: new Date("2026-12-05T12:20:00.000Z"),
      },
      {
        id: "ovr_2",
        userId: "user_1",
        opportunityId: "opp_restricted",
        title: "Senior Cloud Intern",
        organization: "CloudCo",
        originalOutcome: "NOT_ELIGIBLE",
        action: "OVERRIDE_SHOW",
        reason: "Checking details anyway",
        createdAt,
      },
      {
        id: "ovr_1",
        userId: "user_1",
        opportunityId: "opp_revoked",
        title: "Old Role",
        organization: "CoA",
        originalOutcome: "NOT_ELIGIBLE",
        action: "OVERRIDE_SHOW",
        reason: "",
        createdAt: new Date("2026-12-05T12:00:00.000Z"),
      },
    ]);

    const active = await listActiveOverrides("user_1");
    expect(active.activeOpportunityIds).toEqual(["opp_restricted"]);
    expect(active.events).toHaveLength(3);
  });

  it("tracks dismissed and restored opportunities independently from show-anyway overrides", async () => {
    mockPrisma.eligibilityOverrideEvent.create.mockResolvedValue({
      id: "ov_dismiss",
      userId: "user_1",
      opportunityId: "opp_hide",
      title: "Unwanted Role",
      organization: "CoX",
      originalOutcome: "ELIGIBLE",
      action: "DISMISS",
      reason: "User removed opportunity from list.",
      createdAt: new Date("2026-12-06T12:00:00.000Z"),
    });

    const dismissed = await recordEligibilityOverride("user_1", {
      opportunityId: "opp_hide",
      title: "Unwanted Role",
      organization: "CoX",
      action: "DISMISS",
    });
    expect(dismissed.action).toBe("DISMISS");
    expect(dismissed.originalOutcome).toBe("ELIGIBLE");

    mockPrisma.eligibilityOverrideEvent.findMany.mockResolvedValue([
      {
        id: "ov_4",
        userId: "user_1",
        opportunityId: "opp_restored",
        title: "Restored Role",
        organization: "CoY",
        originalOutcome: "DISMISSED",
        action: "RESTORE",
        reason: "",
        createdAt: new Date("2026-12-06T12:05:00.000Z"),
      },
      {
        id: "ov_3",
        userId: "user_1",
        opportunityId: "opp_restored",
        title: "Restored Role",
        organization: "CoY",
        originalOutcome: "DISMISSED",
        action: "DISMISS",
        reason: "",
        createdAt: new Date("2026-12-06T12:00:00.000Z"),
      },
      {
        id: "ov_2",
        userId: "user_1",
        opportunityId: "opp_hide",
        title: "Unwanted Role",
        organization: "CoX",
        originalOutcome: "DISMISSED",
        action: "DISMISS",
        reason: "",
        createdAt: new Date("2026-12-06T12:01:00.000Z"),
      },
    ]);

    const state = await listActiveOverrides("user_1");
    expect(state.dismissedOpportunityIds).toEqual(["opp_hide"]);
  });

  it("forwards latest saved EligibilityAssessmentRecord snapshot to Application Prep and handles invalid JSON safely", async () => {
    mockPrisma.savedOpportunity.findFirst.mockResolvedValue({
      id: "saved_1",
      userId: "user_1",
      title: "Cloud Intern",
      organization: "EuroCloud",
      opportunityType: "Internship",
      deadline: "2026-12-30",
      sourceUrl: "https://eurocloud.example/jobs/1",
      sourceName: "url",
      opportunityId: "opp_cloud_1",
      externalId: null,
      lastOutcome: "POTENTIALLY_ELIGIBLE",
      descriptionSummary: "Cloud backend internship",
      fitScore: 0.72,
      eligibilityStatus: "Eligible: Yes",
      rationale: null,
      status: "Saved",
      notes: "",
      applicationUrl: "https://eurocloud.example/apply",
      submissionChannel: "web_form",
      submittedAt: null,
      outcomeStage: "Pending",
      checklistJson: "[]",
      prepPackJson: null,
      prepGeneratedAt: null,
      prepApproved: false,
      prepApprovedAt: null,
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-01T00:00:00Z"),
    });

    mockProfileService.getProfileForUser.mockResolvedValue({
      name: "Hana Tesfaye",
      graduationYear: 2027,
      skills: ["Python"],
      educationLevel: "Undergraduate",
      targetRole: "Backend Engineer",
    });

    const storedReport = {
      outcome: "POTENTIALLY_ELIGIBLE",
      assessment_completeness: "complete_structured",
      schema_version: 2,
      engine_version: "eligibility-engine-v1.0",
      summary: "Confirm work authorization",
      tier1_checks: [],
      tier2_checks: [],
      tier3_checks: [],
      blocking_reasons: [],
      confirmation_prompts: ["Confirm EU work authorization on profile."],
      conflict_warnings: [],
      completeness_warnings: [],
      audit_trail: [],
    };

    mockPrisma.eligibilityAssessmentRecord.findFirst.mockResolvedValue({
      id: "snap_99",
      userId: "user_1",
      opportunityId: "opp_cloud_1",
      eligibilityReportJson: JSON.stringify(storedReport),
    });

    mockAiClient.prepareApplicationPack.mockResolvedValue({
      detected_channel: "web_form",
      applying_format: "Online form",
      submission_target: "https://eurocloud.example/apply",
      inspection_note: "Parsed form",
      action_steps: ["Verify authorization"],
      draft_kind: "form_answers",
      email_subject: null,
      draft_text: "Draft answer text",
      form_qa: [],
      used_profile_assets: [],
      evidence_citations: ["Education: B.Sc. @ AAU"],
      eligibility_preflight: {
        outcome: "POTENTIALLY_ELIGIBLE",
        blocking_reasons: [],
        confirmation_prompts: ["Confirm EU work authorization on profile."],
        conflict_warnings: [],
        advice: "Eligibility Pre-Flight Notice",
      },
      missing_info_warnings: ["Confirmation needed: Confirm EU work authorization on profile."],
      requires_human_approval: true,
    });

    mockPrisma.savedOpportunity.update.mockImplementation(async ({ data }) => ({
      id: "saved_1",
      userId: "user_1",
      title: "Cloud Intern",
      organization: "EuroCloud",
      opportunityType: "Internship",
      deadline: "2026-12-30",
      sourceUrl: "https://eurocloud.example/jobs/1",
      sourceName: "url",
      opportunityId: "opp_cloud_1",
      externalId: null,
      lastOutcome: "POTENTIALLY_ELIGIBLE",
      descriptionSummary: "Cloud backend internship",
      fitScore: 0.72,
      eligibilityStatus: "Eligible: Yes",
      rationale: null,
      status: "Saved",
      notes: "",
      applicationUrl: "https://eurocloud.example/apply",
      submissionChannel: "web_form",
      submittedAt: null,
      outcomeStage: "Pending",
      checklistJson: data.checklistJson,
      prepPackJson: data.prepPackJson,
      prepGeneratedAt: data.prepGeneratedAt,
      prepApproved: false,
      prepApprovedAt: null,
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-05T00:00:00Z"),
    }));

    const result = await prepareSavedOpportunity("user_1", "saved_1");

    expect(mockPrisma.eligibilityAssessmentRecord.findFirst).toHaveBeenCalledWith({
      where: { userId: "user_1", opportunityId: "opp_cloud_1" },
      orderBy: { evaluatedAt: "desc" },
    });
    expect(mockAiClient.prepareApplicationPack).toHaveBeenCalledWith(
      expect.objectContaining({
        eligibility_report: storedReport,
      })
    );
    expect(result.prepPack?.eligibility_preflight?.outcome).toBe("POTENTIALLY_ELIGIBLE");
    expect(result.prepPack?.evidence_citations).toEqual(["Education: B.Sc. @ AAU"]);

    // Verify corrupt JSON in snapshot falls back cleanly to null without crashing
    mockPrisma.eligibilityAssessmentRecord.findFirst.mockResolvedValueOnce({
      id: "snap_bad",
      userId: "user_1",
      opportunityId: "opp_cloud_1",
      eligibilityReportJson: "{corrupt-json",
    });
    await prepareSavedOpportunity("user_1", "saved_1");
    expect(mockAiClient.prepareApplicationPack).toHaveBeenLastCalledWith(
      expect.objectContaining({
        eligibility_report: null,
      })
    );
  });

  it("deduplicates concurrent catalog refresh calls and tracks last refreshed timestamp", async () => {
    mockProfileService.getProfileForUser.mockResolvedValue({
      userId: "user_1",
      name: "Chera",
      email: "chera@example.com",
      graduationYear: 2027,
      educationLevel: "Undergraduate",
      targetRole: "Backend Engineer",
      skills: ["Python"],
      updatedAt: "2026-12-07T00:00:00.000Z",
    });
    mockSourceService.listSourcesForUser.mockResolvedValue([
      {
        id: "s1",
        key: "remotive",
        name: "Remotive",
        kind: "builtin",
        url: "https://remotive.com",
        description: "",
        enabled: true,
      },
    ]);

    let resolveCollect!: (value: unknown) => void;
    mockAiClient.collectOpportunities.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCollect = resolve;
        })
    );

    const p1 = collectForUser("user_1", 3);
    const p2 = collectForUser("user_1", 3);

    await vi.waitFor(() => {
      expect(mockAiClient.collectOpportunities).toHaveBeenCalledTimes(1);
    });

    resolveCollect({
      candidate_name: "Chera",
      search_keywords_used: ["python"],
      fetched_count: 5,
      extracted_count: 5,
      indexed_count: 2,
      skipped_existing: 3,
      blocked_count: 0,
      failed_count: 0,
      source_errors: ["arbeitnow: timeout"],
      collected_opportunities: [],
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(r2);
    expect(mockAiClient.collectOpportunities).toHaveBeenCalledTimes(1);

    const status = getCatalogRefreshStatus();
    expect(status.refreshing).toBe(false);
    expect(status.last_refreshed_at).toBeTruthy();
    expect(status.last_source_errors).toEqual(["arbeitnow: timeout"]);
  });

  it("assesses a single catalog opportunity and persists its eligibility snapshot", async () => {
    mockProfileService.getProfileForUser.mockResolvedValue({
      userId: "user_1",
      name: "Chera",
      email: "chera@example.com",
      graduationYear: 2027,
      educationLevel: "Undergraduate",
      targetRole: "Backend Engineer",
      skills: ["Python"],
      updatedAt: "2026-12-07T00:00:00.000Z",
    });
    mockAiClient.assessOpportunity.mockResolvedValue({
      candidate_name: "Chera",
      opportunity_title: "Python Intern",
      opportunity_id: "opp_py_1",
      is_eligible: true,
      deadline_status: "ACTIVE",
      days_remaining: 12,
      matched_skills: ["Python"],
      missing_skills: [],
      verdict_summary: "Eligible for internship.",
      eligibility: {
        outcome: "ELIGIBLE",
        assessment_completeness: "complete_structured",
        schema_version: 2,
        engine_version: "eligibility-engine-v1.0",
        summary: "Eligible for internship.",
        tier1_checks: [],
        tier2_checks: [],
        tier3_checks: [],
        blocking_reasons: [],
        confirmation_prompts: [],
        conflict_warnings: [],
        completeness_warnings: [],
        audit_trail: [],
      },
      fit: {
        score: 0.88,
        label: "High Alignment",
        components: {
          mandatory_skill_coverage: 1,
          preferred_skill_coverage: 0.5,
          semantic_similarity: 0.85,
          role_alignment: 0.9,
        },
        weights: {
          mandatory_skills: 0.4,
          preferred_skills: 0.2,
          semantic_similarity: 0.25,
          role_alignment: 0.15,
        },
        explanation: "Strong fit.",
      },
      trace: { user_query: "", steps: [], final_answer: "" },
    });

    const result = await assessIndexedOpportunityForUser("user_1", {
      opportunity_id: "opp_py_1",
      title: "Python Intern",
      organization: "CloudCorp",
      opportunity_type: "internship",
      deadline: "2026-12-20",
      is_remote: true,
      location: "Remote",
      mandatory_skills: ["Python"],
      target_graduation_years: [2027],
      source_url: "https://example.com/1",
      source_name: "remotive",
      description_summary: "Python backend intern.",
    });

    expect(result.eligibility?.outcome).toBe("ELIGIBLE");
    expect(mockPrisma.eligibilityAssessmentRecord.create).toHaveBeenCalledTimes(1);
  });
});
