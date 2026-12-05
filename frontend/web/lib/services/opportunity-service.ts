import { prisma } from "@/lib/prisma";
import {
  analyzeOpportunity,
  collectOpportunities,
  discoverOpportunities,
  listIndexedOpportunities,
} from "@/lib/ai-client";
import { ServiceError } from "@/lib/http";
import {
  getProfileForUser,
  toFastApiCandidatePayload,
} from "@/lib/services/profile-service";
import { listSourcesForUser } from "@/lib/services/source-service";
import {
  PIPELINE_STATUSES,
  type PipelineStatus,
} from "@/lib/types/pipeline";
import type {
  CollectionReport,
  DiscoveryResult,
  IndexedOpportunitiesResponse,
  UrlAnalysisResponse,
} from "@/lib/types/ai";

export { PIPELINE_STATUSES, type PipelineStatus };

export interface SaveOpportunityInput {
  title: string;
  organization: string;
  opportunityType?: string;
  deadline?: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
  descriptionSummary?: string | null;
  fitScore?: number | null;
  eligibilityStatus?: string | null;
  rationale?: string | null;
  status?: string;
  notes?: string;
}

export interface UpdateSavedOpportunityInput {
  status?: string;
  notes?: string;
}

export interface AnalyzeOpportunityInput {
  url?: string | null;
  rawText?: string | null;
  saveToIndex?: boolean;
}

function assertPipelineStatus(value: string): PipelineStatus {
  if ((PIPELINE_STATUSES as readonly string[]).includes(value)) {
    return value as PipelineStatus;
  }
  throw new ServiceError(
    400,
    `status must be one of: ${PIPELINE_STATUSES.join(", ")}.`,
    "VALIDATION_ERROR"
  );
}

async function loadReadyCandidatePayload(userId: string) {
  const profile = await getProfileForUser(userId);
  if (!profile.targetRole.trim() && profile.skills.length === 0) {
    throw new ServiceError(
      400,
      "Set a target role or at least one skill in your profile before running AI discovery.",
      "PROFILE_INCOMPLETE"
    );
  }
  return toFastApiCandidatePayload(profile);
}

export async function collectForUser(
  userId: string,
  limitPerSource = 3,
  rssFeeds: string[] = []
): Promise<CollectionReport> {
  const candidate = await loadReadyCandidatePayload(userId);
  const clampedLimit = Math.min(Math.max(Math.trunc(limitPerSource), 1), 10);

  const userSources = await listSourcesForUser(userId);
  const enabledBuiltinKeys = userSources
    .filter((src) => src.kind === "builtin" && src.enabled)
    .map((src) => src.key);
  const enabledRssFeeds = userSources
    .filter((src) => src.kind === "rss" && src.enabled)
    .map((src) => src.url);

  const combinedFeeds = Array.from(
    new Set([
      ...enabledRssFeeds,
      ...rssFeeds.map((url) => url.trim()).filter(Boolean),
    ])
  );

  if (enabledBuiltinKeys.length === 0 && combinedFeeds.length === 0) {
    throw new ServiceError(
      400,
      "Enable at least one job source or add a custom RSS feed before collecting.",
      "NO_ACTIVE_SOURCES"
    );
  }

  return collectOpportunities(
    candidate,
    clampedLimit,
    combinedFeeds,
    enabledBuiltinKeys
  );
}

export async function discoverForUser(
  userId: string,
  topK = 5
): Promise<DiscoveryResult> {
  const candidate = await loadReadyCandidatePayload(userId);
  const clampedTopK = Math.min(Math.max(Math.trunc(topK), 1), 10);
  return discoverOpportunities(candidate, clampedTopK);
}

export async function analyzeForUser(
  userId: string,
  input: AnalyzeOpportunityInput
): Promise<UrlAnalysisResponse> {
  const url = typeof input.url === "string" ? input.url.trim() : "";
  const rawText = typeof input.rawText === "string" ? input.rawText.trim() : "";

  if (!url && !rawText) {
    throw new ServiceError(
      400,
      "Provide a public job URL or paste the job posting text.",
      "VALIDATION_ERROR"
    );
  }

  const profile = await getProfileForUser(userId);
  const candidate = toFastApiCandidatePayload(profile);

  return analyzeOpportunity({
    url: url || null,
    raw_text: rawText || null,
    candidate,
    save_to_index: Boolean(input.saveToIndex),
  });
}

export async function listIndexedFeed(): Promise<IndexedOpportunitiesResponse> {
  return listIndexedOpportunities();
}

export async function listSavedOpportunities(
  userId: string,
  statusFilter?: string | null
) {
  const status = statusFilter ? assertPipelineStatus(statusFilter) : undefined;
  return prisma.savedOpportunity.findMany({
    where: {
      userId,
      ...(status ? { status } : {}),
    },
    orderBy: { updatedAt: "desc" },
  });
}

export async function saveOpportunityForUser(
  userId: string,
  input: SaveOpportunityInput
) {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const organization =
    typeof input.organization === "string" ? input.organization.trim() : "";

  if (!title || !organization) {
    throw new ServiceError(
      400,
      "title and organization are required.",
      "VALIDATION_ERROR"
    );
  }

  const status = input.status ? assertPipelineStatus(input.status) : "Discovered";
  const opportunityType = input.opportunityType?.trim() || "Internship";
  const notes = typeof input.notes === "string" ? input.notes : "";

  return prisma.savedOpportunity.upsert({
    where: {
      userId_title_organization: {
        userId,
        title,
        organization,
      },
    },
    create: {
      userId,
      title,
      organization,
      opportunityType,
      deadline: input.deadline ?? null,
      sourceUrl: input.sourceUrl ?? null,
      sourceName: input.sourceName ?? null,
      descriptionSummary: input.descriptionSummary ?? null,
      fitScore: typeof input.fitScore === "number" ? input.fitScore : null,
      eligibilityStatus: input.eligibilityStatus ?? null,
      rationale: input.rationale ?? null,
      status,
      notes,
    },
    update: {
      opportunityType,
      deadline: input.deadline ?? undefined,
      sourceUrl: input.sourceUrl ?? undefined,
      sourceName: input.sourceName ?? undefined,
      descriptionSummary: input.descriptionSummary ?? undefined,
      fitScore: typeof input.fitScore === "number" ? input.fitScore : undefined,
      eligibilityStatus: input.eligibilityStatus ?? undefined,
      rationale: input.rationale ?? undefined,
      status,
      ...(input.notes !== undefined ? { notes } : {}),
    },
  });
}

export async function updateSavedOpportunity(
  userId: string,
  id: string,
  input: UpdateSavedOpportunityInput
) {
  const existing = await prisma.savedOpportunity.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    throw new ServiceError(404, "Saved opportunity not found.", "NOT_FOUND");
  }

  const nextStatus =
    input.status !== undefined ? assertPipelineStatus(input.status) : existing.status;
  const nextNotes =
    input.notes !== undefined ? String(input.notes) : existing.notes;

  return prisma.savedOpportunity.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      notes: nextNotes,
    },
  });
}

export async function deleteSavedOpportunity(
  userId: string,
  id: string
): Promise<void> {
  const result = await prisma.savedOpportunity.deleteMany({
    where: { id, userId },
  });

  if (result.count === 0) {
    throw new ServiceError(404, "Saved opportunity not found.", "NOT_FOUND");
  }
}
