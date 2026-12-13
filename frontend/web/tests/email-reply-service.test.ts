import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), update: vi.fn() },
  savedOpportunity: { findMany: vi.fn(), updateMany: vi.fn() },
  emailReply: {
    create: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
  $transaction: vi.fn(),
}));
const mockAi = vi.hoisted(() => ({
  analyzeEmailReply: vi.fn(),
}));
const mockProfile = vi.hoisted(() => ({
  getProfileForUser: vi.fn(),
  toFastApiCandidatePayload: vi.fn(() => ({
    name: "Selam",
    graduation_year: 2027,
    skills: ["Python"],
    education_level: "Undergraduate",
    target_role: "Backend Intern",
  })),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/ai-client", () => mockAi);
vi.mock("@/lib/services/profile-service", () => mockProfile);

import {
  extractForwardingTokenFromAddress,
  getApplicationTimelineAndNudges,
  ingestEmailReplyForUser,
  reviewEmailReplyAction,
} from "@/lib/services/email-reply-service";

describe("email-reply-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProfile.getProfileForUser.mockResolvedValue({ userId: "u1", name: "Selam" });
  });

  it("ingests a reply, matches it to a saved application, and leaves status pending approval", async () => {
    mockPrisma.savedOpportunity.findMany.mockResolvedValue([
      {
        id: "app_1",
        title: "Backend Intern",
        organization: "Acme Labs",
        status: "Submitted",
        outcomeStage: "Applied",
      },
    ]);
    mockAi.analyzeEmailReply.mockResolvedValue({
      category: "interview_invite",
      organization: "Acme Labs",
      role_title: "Backend Intern",
      matched_application_id: "app_1",
      match_confidence: 0.94,
      scam_risk: "low",
      scam_warnings: [],
      proposed_outcome_stage: "Interviewing",
      proposed_action_summary: "Update stage to Interviewing and confirm slot.",
      proposed_draft_subject: "Re: Interview",
      proposed_draft_body: "Thank you, Tuesday works!",
      proposed_event_title: "Acme Labs Interview",
      proposed_event_date: "2026-12-20T10:00:00Z",
      gentle_message: null,
      summary: "Interview invite from Acme Labs.",
    });

    const now = new Date("2026-12-13T10:00:00Z");
    mockPrisma.emailReply.create.mockResolvedValue({
      id: "rep_1",
      userId: "u1",
      savedOpportunityId: "app_1",
      ingestionSource: "paste",
      externalMessageId: null,
      sender: "hr@acmelabs.com",
      subject: "Interview Invitation",
      bodyText: "Join us Tuesday",
      receivedAt: now,
      category: "interview_invite",
      scamRisk: "low",
      scamWarningsJson: "[]",
      summary: "Interview invite from Acme Labs.",
      proposedOutcomeStage: "Interviewing",
      proposedActionSummary: "Update stage to Interviewing and confirm slot.",
      proposedDraftSubject: "Re: Interview",
      proposedDraftBody: "Thank you, Tuesday works!",
      proposedEventTitle: "Acme Labs Interview",
      proposedEventDate: "2026-12-20T10:00:00Z",
      gentleMessage: null,
      approvalStatus: "pending",
      approvedAt: null,
      isRead: false,
      createdAt: now,
      updatedAt: now,
      savedOpportunity: {
        id: "app_1",
        title: "Backend Intern",
        organization: "Acme Labs",
        status: "Submitted",
        outcomeStage: "Applied",
      },
    });

    const dto = await ingestEmailReplyForUser("u1", {
      sender: "hr@acmelabs.com",
      subject: "Interview Invitation",
      rawBody: "Join us Tuesday",
    });

    expect(dto.approvalStatus).toBe("pending");
    expect(dto.isRead).toBe(false);
    expect(dto.savedOpportunityId).toBe("app_1");
    expect(mockPrisma.savedOpportunity.updateMany).not.toHaveBeenCalled();
  });

  it("updates SavedOpportunity.outcomeStage only when student approves, and not when dismissed", async () => {
    const now = new Date("2026-12-13T10:00:00Z");
    mockPrisma.emailReply.findFirst.mockResolvedValue({
      id: "rep_1",
      userId: "u1",
      savedOpportunityId: "app_1",
      proposedOutcomeStage: "Interviewing",
    });

    const txSavedUpdate = vi.fn().mockResolvedValue({ count: 1 });
    const txReplyUpdate = vi.fn().mockResolvedValue({
      id: "rep_1",
      userId: "u1",
      savedOpportunityId: "app_1",
      ingestionSource: "paste",
      externalMessageId: null,
      sender: "hr@acmelabs.com",
      subject: "Interview Invitation",
      bodyText: "Join us Tuesday",
      receivedAt: now,
      category: "interview_invite",
      scamRisk: "low",
      scamWarningsJson: "[]",
      summary: "Interview invite",
      proposedOutcomeStage: "Interviewing",
      proposedActionSummary: "Update stage",
      proposedDraftSubject: "Re: Interview",
      proposedDraftBody: "Sounds great!",
      proposedEventTitle: null,
      proposedEventDate: null,
      gentleMessage: null,
      approvalStatus: "approved",
      approvedAt: now,
      isRead: true,
      createdAt: now,
      updatedAt: now,
      savedOpportunity: null,
    });

    mockPrisma.$transaction.mockImplementation(async (fn) =>
      fn({
        savedOpportunity: { updateMany: txSavedUpdate },
        emailReply: { update: txReplyUpdate },
      })
    );

    const approved = await reviewEmailReplyAction("u1", "rep_1", { action: "approve" });
    expect(approved.approvalStatus).toBe("approved");
    expect(txSavedUpdate).toHaveBeenCalledWith({
      where: { id: "app_1", userId: "u1" },
      data: { outcomeStage: "Interviewing" },
    });

    txSavedUpdate.mockClear();
    await reviewEmailReplyAction("u1", "rep_1", { action: "dismiss" });
    expect(txSavedUpdate).not.toHaveBeenCalled();
  });

  it("builds 5-stage timelines and generates follow-up nudges for stale applications", async () => {
    const tenDaysAgo = new Date("2026-12-03T10:00:00Z");
    const now = new Date("2026-12-13T10:00:00Z");
    mockPrisma.savedOpportunity.findMany.mockResolvedValue([
      {
        id: "app_1",
        title: "Backend Intern",
        organization: "Acme Labs",
        status: "Submitted",
        outcomeStage: "Applied",
        submittedAt: tenDaysAgo,
        updatedAt: tenDaysAgo,
      },
    ]);
    mockPrisma.emailReply.findMany.mockResolvedValue([]);

    const { timelines, nudges } = await getApplicationTimelineAndNudges("u1", 7, now);
    expect(timelines).toHaveLength(1);
    expect(timelines[0]?.steps.find((s) => s.stage === "applied")?.reached).toBe(true);
    expect(timelines[0]?.steps.find((s) => s.stage === "interview")?.reached).toBe(false);
    expect(nudges).toHaveLength(1);
    expect(nudges[0]?.daysWaiting).toBe(10);
    expect(nudges[0]?.requiresHumanApproval).toBe(true);
  });

  it("extracts forwarding token from replies+<token>@domain", () => {
    expect(extractForwardingTokenFromAddress("replies+abcdef123456@inbound.opportunityhub.app")).toBe(
      "abcdef123456"
    );
    expect(extractForwardingTokenFromAddress("bad@example.com")).toBeNull();
  });
});
