import { describe, expect, it } from "vitest";
import { classifyEmployerEmail } from "@/lib/replies/classify";
import { DEMO_APPLICATIONS } from "@/lib/replies/demo-data";
import { completeSetup, emptyState, parseRepliesState, quietApplications } from "@/lib/replies/store";
import { buildApplicationTimeline } from "@/lib/replies/timeline";
import { buildDemoReplies } from "@/lib/replies/demo-data";

describe("employer replies UX helpers", () => {
  it("classifies interview, rejection, and fee-scam mail", () => {
    const interview = classifyEmployerEmail({
      senderName: "Liya",
      senderEmail: "careers@uneca.org",
      subject: "Interview invitation — Data fellowship",
      body: "Please join a Zoom interview on 2026-12-16 at 10:00.",
      applications: DEMO_APPLICATIONS,
    });
    expect(interview.category).toBe("interview_invite");
    expect(interview.matchedApplicationId).toBe("demo-app-eca");
    expect(interview.proposedActions.some((a) => a.kind === "draft_reply")).toBe(
      true
    );
    expect(interview.proposedActions.some((a) => a.kind === "set_reminder")).toBe(
      true
    );

    const rejection = classifyEmployerEmail({
      senderName: "Andela",
      senderEmail: "campus@andela.com",
      subject: "Update",
      body: "We will not be proceeding with your Graduate engineer application.",
      applications: DEMO_APPLICATIONS,
    });
    expect(rejection.category).toBe("rejection");
    expect(rejection.gentleMessage).toBeTruthy();

    const scam = classifyEmployerEmail({
      senderName: "HR Desk",
      senderEmail: "offer@globaltalent-desk.biz",
      subject: "URGENT pay the processing fee",
      body: "Pay a processing fee by Western Union within 24 hours or lose the seat. WhatsApp only.",
      applications: DEMO_APPLICATIONS,
    });
    expect(scam.scamRisk).toBe("high");
    expect(scam.proposedActions.some((a) => a.kind === "scam_warning")).toBe(
      true
    );
  });

  it("builds applied → interview timeline from replies", () => {
    const app = DEMO_APPLICATIONS.find((a) => a.id === "demo-app-eca");
    expect(app).toBeTruthy();
    const replies = buildDemoReplies().filter(
      (r) => r.matchedApplicationId === "demo-app-eca"
    );
    const nodes = buildApplicationTimeline(app!, replies);
    expect(nodes[0]?.status).toBe("done");
    const interview = nodes.find((n) => n.stage === "interview");
    expect(interview?.status).toBe("current");
  });

  it("parses stored state without seeding mock replies after setup", () => {
    const parsed = parseRepliesState({
      setup: { completed: true, forwardAddress: "a@b.c" },
      replies: [{ id: "keep-me" }, { id: "demo-old" }],
    });
    expect(parsed.setup.completed).toBe(true);
    expect(parsed.setup.pasteEnabled).toBe(true);
    expect(parsed.replies).toHaveLength(1);
    expect(parsed.replies[0]?.id).toBe("keep-me");

    const completed = completeSetup(emptyState(), { forwardEnabled: true });
    expect(completed.setup.completed).toBe(true);
    expect(completed.replies).toHaveLength(0);
    expect(completed.applications).toHaveLength(0);
  });

  it("flags quiet applications after the silence threshold", () => {
    const state = {
      ...emptyState(),
      setup: { ...emptyState().setup, completed: true },
      applications: DEMO_APPLICATIONS,
      replies: buildDemoReplies(),
    };
    const now = Date.parse("2026-12-11T12:00:00.000Z");
    const quiet = quietApplications(state, now);
    expect(quiet.some((row) => row.application.id === "demo-app-awash")).toBe(
      true
    );
  });
});
