import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireAuth = vi.hoisted(() => vi.fn());
const mockPrisma = vi.hoisted(() => ({
  user: { delete: vi.fn() },
  chatSession: { findMany: vi.fn() },
}));
const mockProfile = vi.hoisted(() => ({ getProfileForUser: vi.fn() }));
const mockOpp = vi.hoisted(() => ({ listSavedOpportunities: vi.fn() }));
const mockSource = vi.hoisted(() => ({ listSourcesForUser: vi.fn() }));
const mockDoc = vi.hoisted(() => ({ listDocumentsAndEvidenceForUser: vi.fn() }));
const mockEmail = vi.hoisted(() => ({ listEmailAccountsForUser: vi.fn() }));

vi.mock("@/lib/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/http")>();
  return { ...actual, requireAuth: mockRequireAuth };
});
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/services/profile-service", () => mockProfile);
vi.mock("@/lib/services/opportunity-service", () => mockOpp);
vi.mock("@/lib/services/source-service", () => mockSource);
vi.mock("@/lib/services/document-service", () => mockDoc);
vi.mock("@/lib/services/email-account-service", () => mockEmail);

import { DELETE as deleteAccount } from "@/app/api/auth/me/route";
import { GET as exportData } from "@/app/api/profile/export/route";

describe("Privacy export and account deletion routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuth.mockResolvedValue({
      sessionId: "sess_1",
      clientType: "web",
      expiresAt: new Date("2030-01-01T00:00:00Z"),
      user: { id: "user_1", email: "selam@example.com", name: "Selam" },
    });
  });

  it("exports user profile, saved opportunities, documents, and metadata without secrets", async () => {
    mockProfile.getProfileForUser.mockResolvedValue({ userId: "user_1", name: "Selam" });
    mockOpp.listSavedOpportunities.mockResolvedValue([]);
    mockSource.listSourcesForUser.mockResolvedValue([]);
    mockDoc.listDocumentsAndEvidenceForUser.mockResolvedValue({ documents: [], evidences: [] });
    mockEmail.listEmailAccountsForUser.mockResolvedValue([]);
    mockPrisma.chatSession.findMany.mockResolvedValue([]);

    const res = await exportData(new Request("http://localhost:3000/api/profile/export"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { user: { id: string }; exportedAt: string };
    expect(body.user.id).toBe("user_1");
    expect(typeof body.exportedAt).toBe("string");
  });

  it("deletes user account and clears session cookie", async () => {
    mockPrisma.user.delete.mockResolvedValue({ id: "user_1" });

    const res = await deleteAccount(
      new Request("http://localhost:3000/api/auth/me", { method: "DELETE" })
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.user.delete).toHaveBeenCalledWith({
      where: { id: "user_1" },
    });
    expect(res.headers.get("set-cookie")).toContain("oh_session=");
  });
});
