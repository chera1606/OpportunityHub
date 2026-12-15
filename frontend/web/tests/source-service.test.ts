import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  jobSource: {
    findMany: vi.fn(),
    upsert: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import {
  DEFAULT_BUILTIN_SOURCES,
  addCustomSourceForUser,
  deleteCustomSourceForUser,
  listSourcesForUser,
  toggleSourceForUser,
} from "@/lib/services/source-service";

describe("source-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("seeds default built-in sources when a user has none yet", async () => {
    const now = new Date("2026-12-04T12:00:00.000Z");
    mockPrisma.jobSource.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: "src_1",
          key: "remotive",
          name: "Remotive",
          kind: "builtin",
          url: "https://remotive.com/api/remote-jobs",
          enabled: true,
          updatedAt: now,
        },
      ]);
    mockPrisma.jobSource.upsert.mockResolvedValue({});

    const sources = await listSourcesForUser("user_1");

    expect(mockPrisma.jobSource.upsert).toHaveBeenCalledTimes(
      DEFAULT_BUILTIN_SOURCES.length
    );
    expect(sources).toHaveLength(1);
    expect(sources[0].key).toBe("remotive");
  });

  it("blocks internal or loopback URLs when adding a custom source", async () => {
    await expect(
      addCustomSourceForUser("user_1", {
        name: "Local Test",
        url: "http://127.0.0.1:8000/feed.xml",
      })
    ).rejects.toMatchObject({ status: 400, code: "SSRF_BLOCKED" });

    expect(mockPrisma.jobSource.create).not.toHaveBeenCalled();
  });

  it("rejects duplicate custom feed URLs with 409 SOURCE_EXISTS", async () => {
    mockPrisma.jobSource.findUnique.mockResolvedValue({ id: "existing" });

    await expect(
      addCustomSourceForUser("user_1", {
        name: "Afriwork Feed",
        url: "https://jobs.example.com/feed.xml",
      })
    ).rejects.toMatchObject({ status: 409, code: "SOURCE_EXISTS" });
  });

  it("enforces tenant isolation on toggle and blocks deleting built-in sources", async () => {
    mockPrisma.jobSource.findFirst.mockResolvedValueOnce(null);
    await expect(
      toggleSourceForUser("user_b", "src_owned_by_a", false)
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });

    mockPrisma.jobSource.findFirst.mockResolvedValueOnce({
      id: "src_builtin",
      userId: "user_1",
      kind: "builtin",
    });
    await expect(
      deleteCustomSourceForUser("user_1", "src_builtin")
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it("auto-detects and normalizes public Telegram channels to t.me/s/<channel>", async () => {
    const now = new Date("2026-12-05T12:00:00.000Z");
    mockPrisma.jobSource.findUnique.mockResolvedValue(null);
    mockPrisma.jobSource.create.mockResolvedValue({
      id: "src_tg_1",
      key: "custom-tg123",
      name: "Afriwork Telegram",
      kind: "telegram",
      url: "https://t.me/s/freelance_ethio",
      enabled: true,
      updatedAt: now,
    });

    const created = await addCustomSourceForUser("user_1", {
      name: "Afriwork Telegram",
      url: "https://t.me/freelance_ethio",
      kind: "rss",
    });

    expect(mockPrisma.jobSource.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        kind: "telegram",
        url: "https://t.me/s/freelance_ethio",
      }),
    });
    expect(created.kind).toBe("telegram");
    expect(created.url).toBe("https://t.me/s/freelance_ethio");
  });
});
