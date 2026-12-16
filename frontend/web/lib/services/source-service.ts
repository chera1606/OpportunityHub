import { createHash } from "node:crypto";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { ServiceError } from "@/lib/http";

export interface BuiltinSourceSeed {
  key: string;
  name: string;
  kind: "builtin";
  url: string;
}

export const DEFAULT_BUILTIN_SOURCES: BuiltinSourceSeed[] = [
  {
    key: "remotive",
    name: "Remotive",
    kind: "builtin",
    url: "https://remotive.com/api/remote-jobs",
  },
  {
    key: "arbeitnow",
    name: "Arbeitnow",
    kind: "builtin",
    url: "https://www.arbeitnow.com/api/job-board-api",
  },
  {
    key: "themuse",
    name: "The Muse",
    kind: "builtin",
    url: "https://www.themuse.com/api/public/jobs",
  },
  {
    key: "remoteok",
    name: "RemoteOK",
    kind: "builtin",
    url: "https://remoteok.com/api",
  },
  {
    key: "himalayas",
    name: "Himalayas",
    kind: "builtin",
    url: "https://himalayas.app/jobs/api",
  },
  {
    key: "jobicy",
    name: "Jobicy",
    kind: "builtin",
    url: "https://jobicy.com/api/v2/remote-jobs",
  },
  {
    key: "workingnomads",
    name: "Working Nomads",
    kind: "builtin",
    url: "https://www.workingnomads.com/api/exposed_jobs/",
  },
  {
    key: "weworkremotely",
    name: "We Work Remotely",
    kind: "builtin",
    url: "https://weworkremotely.com/remote-jobs.rss",
  },
  {
    key: "hnjobs",
    name: "Hacker News Jobs",
    kind: "builtin",
    url: "https://hacker-news.firebaseio.com/v0/jobstories.json",
  },
];

export interface JobSourceDto {
  id: string;
  key: string;
  name: string;
  kind: string;
  url: string;
  enabled: boolean;
  updatedAt: string;
}

export interface CreateCustomSourceInput {
  name: string;
  url: string;
  kind?: string;
}

export function isTelegramChannelUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (
      host !== "t.me" &&
      host !== "www.t.me" &&
      host !== "telegram.me" &&
      host !== "www.telegram.me"
    ) {
      return false;
    }
    const segments = parsed.pathname.split("/").filter(Boolean);
    const cleaned =
      segments[0]?.toLowerCase() === "s" ? segments.slice(1) : segments;
    if (cleaned.length !== 1) {
      return false;
    }
    const handle = cleaned[0];
    if (
      !handle ||
      handle.startsWith("+") ||
      ["joinchat", "addstickers", "share", "proxy", "socks"].includes(
        handle.toLowerCase()
      )
    ) {
      return false;
    }
    return /^[A-Za-z0-9_]{3,}$/.test(handle);
  } catch {
    return false;
  }
}

function normalizeTelegramSourceUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  const segments = parsed.pathname.split("/").filter(Boolean);
  const cleaned =
    segments[0]?.toLowerCase() === "s" ? segments.slice(1) : segments;
  return `https://t.me/s/${cleaned[0]}`;
}

function validateCustomSourceUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new ServiceError(400, "Source URL is required.", "VALIDATION_ERROR");
  }
  const cleaned = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new ServiceError(400, "Provide a valid http:// or https:// URL.", "VALIDATION_ERROR");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ServiceError(
      400,
      "Only http:// or https:// URLs are supported.",
      "VALIDATION_ERROR"
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host.startsWith("10.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new ServiceError(
      400,
      "Internal or loopback URLs are not permitted.",
      "SSRF_BLOCKED"
    );
  }

  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    throw new ServiceError(
      400,
      "Only standard HTTP/HTTPS ports (80, 443) are permitted.",
      "SSRF_BLOCKED"
    );
  }

  return cleaned;
}

function toDto(row: {
  id: string;
  key: string;
  name: string;
  kind: string;
  url: string;
  enabled: boolean;
  updatedAt: Date;
}): JobSourceDto {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    kind: row.kind,
    url: row.url,
    enabled: row.enabled,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function ensureUserSourcesSeeded(userId: string): Promise<void> {
  const existing = await prisma.jobSource.findMany({
    where: { userId },
    select: { key: true },
  });
  const existingKeys = new Set(existing.map((row) => row.key));
  const missing = DEFAULT_BUILTIN_SOURCES.filter(
    (seed) => !existingKeys.has(seed.key)
  );

  if (missing.length === 0) {
    return;
  }

  await Promise.all(
    missing.map((seed) =>
      prisma.jobSource.upsert({
        where: { userId_key: { userId, key: seed.key } },
        create: {
          userId,
          key: seed.key,
          name: seed.name,
          kind: seed.kind,
          url: seed.url,
          enabled: true,
        },
        update: {},
      })
    )
  );
}

export const listSourcesForUser = cache(
  async (userId: string): Promise<JobSourceDto[]> => {
    let rows = await prisma.jobSource.findMany({
      where: { userId },
      orderBy: [{ kind: "asc" }, { createdAt: "asc" }],
    });

    const existingKeys = new Set(rows.map((row) => row.key));
    const missing = DEFAULT_BUILTIN_SOURCES.filter(
      (seed) => !existingKeys.has(seed.key)
    );

    if (missing.length > 0) {
      await Promise.all(
        missing.map((seed) =>
          prisma.jobSource.upsert({
            where: { userId_key: { userId, key: seed.key } },
            create: {
              userId,
              key: seed.key,
              name: seed.name,
              kind: seed.kind,
              url: seed.url,
              enabled: true,
            },
            update: {},
          })
        )
      );
      rows = await prisma.jobSource.findMany({
        where: { userId },
        orderBy: [{ kind: "asc" }, { createdAt: "asc" }],
      });
    }

    return rows.map(toDto);
  }
);

export async function addCustomSourceForUser(
  userId: string,
  input: CreateCustomSourceInput
): Promise<JobSourceDto> {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) {
    throw new ServiceError(400, "Source name is required.", "VALIDATION_ERROR");
  }

  const rawValidated = validateCustomSourceUrl(input.url);
  const telegramDetected = isTelegramChannelUrl(rawValidated);
  if (input.kind === "telegram" && !telegramDetected) {
    throw new ServiceError(
      400,
      "Provide a public Telegram channel URL like https://t.me/freelance_ethio.",
      "VALIDATION_ERROR"
    );
  }

  const url = telegramDetected
    ? normalizeTelegramSourceUrl(rawValidated)
    : rawValidated;
  const kind = telegramDetected
    ? "telegram"
    : input.kind === "webpage"
      ? "webpage"
      : "rss";
  const digest = createHash("sha256").update(url.toLowerCase()).digest("hex").slice(0, 12);
  const key = `custom-${digest}`;

  const existing = await prisma.jobSource.findUnique({
    where: { userId_key: { userId, key } },
  });
  if (existing) {
    throw new ServiceError(
      409,
      "This source URL is already in your list.",
      "SOURCE_EXISTS"
    );
  }

  const created = await prisma.jobSource.create({
    data: {
      userId,
      key,
      name,
      kind,
      url,
      enabled: true,
    },
  });

  return toDto(created);
}

export async function toggleSourceForUser(
  userId: string,
  id: string,
  enabled: unknown
): Promise<JobSourceDto> {
  if (typeof enabled !== "boolean") {
    throw new ServiceError(400, "enabled must be a boolean.", "VALIDATION_ERROR");
  }

  const existing = await prisma.jobSource.findFirst({
    where: { id, userId },
  });
  if (!existing) {
    throw new ServiceError(404, "Job source not found.", "NOT_FOUND");
  }

  const updated = await prisma.jobSource.update({
    where: { id: existing.id },
    data: { enabled },
  });
  return toDto(updated);
}

export async function deleteCustomSourceForUser(
  userId: string,
  id: string
): Promise<void> {
  const existing = await prisma.jobSource.findFirst({
    where: { id, userId },
  });
  if (!existing) {
    throw new ServiceError(404, "Job source not found.", "NOT_FOUND");
  }
  if (existing.kind === "builtin") {
    throw new ServiceError(
      400,
      "Built-in sources cannot be deleted; toggle them off instead.",
      "VALIDATION_ERROR"
    );
  }

  await prisma.jobSource.delete({ where: { id: existing.id } });
}
