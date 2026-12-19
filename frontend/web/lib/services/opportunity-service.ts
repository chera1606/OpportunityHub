import { prisma } from "@/lib/prisma";
import {
  analyzeOpportunity,
  assessOpportunity,
  collectOpportunities,
  deleteOwnedOpportunity,
  discoverOpportunities,
  listIndexedOpportunities,
  prepareApplicationPack,
  streamAnalyzeOpportunity,
  streamCollectOpportunities,
  streamDiscoverOpportunities,
  streamPrepareApplicationPack,
} from "@/lib/ai-client";
import type { OpportunityRecommendation } from "@/lib/types/ai";
import { ServiceError } from "@/lib/http";
import { countUrgentDeadlines } from "@/lib/deadline-utils";
import {
  getProfileForUser,
  toFastApiCandidatePayload,
} from "@/lib/services/profile-service";
import {
  isTelegramChannelUrl,
  listSourcesForUser,
} from "@/lib/services/source-service";
import {
  OUTCOME_STAGES,
  PIPELINE_STATUSES,
  SUBMISSION_CHANNELS,
  type ChecklistItem,
  type OutcomeStage,
  type PipelineStatus,
  type SubmissionChannel,
} from "@/lib/types/pipeline";
import type {
  ApplicationPrepPack,
  AssessmentResult,
  CatalogRefreshMeta,
  CollectionReport,
  DiscoveryResult,
  EligibilityReport,
  IndexedOpportunitiesResponse,
  OpportunitySchema,
  UrlAnalysisResponse,
} from "@/lib/types/ai";

export {
  OUTCOME_STAGES,
  PIPELINE_STATUSES,
  SUBMISSION_CHANNELS,
  countUrgentDeadlines,
  type ChecklistItem,
  type OutcomeStage,
  type PipelineStatus,
  type SubmissionChannel,
};

export interface SavedOpportunityDto {
  id: string;
  userId: string;
  title: string;
  organization: string;
  opportunityType: string;
  deadline: string | null;
  sourceUrl: string | null;
  sourceName: string | null;
  opportunityId: string | null;
  externalId: string | null;
  lastOutcome: string | null;
  descriptionSummary: string | null;
  fitScore: number | null;
  eligibilityStatus: string | null;
  rationale: string | null;
  status: string;
  notes: string;
  applicationUrl: string | null;
  submissionChannel: string;
  submittedAt: string | null;
  outcomeStage: string;
  checklist: ChecklistItem[];
  prepPack: ApplicationPrepPack | null;
  prepGeneratedAt: string | null;
  prepApproved: boolean;
  prepApprovedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrepareSavedOpportunityInput {
  formText?: string | null;
  applicationUrl?: string | null;
  appendChecklistSteps?: boolean;
}

export interface SaveOpportunityInput {
  title: string;
  organization: string;
  opportunityType?: string;
  deadline?: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
  opportunityId?: string | null;
  externalId?: string | null;
  lastOutcome?: string | null;
  descriptionSummary?: string | null;
  fitScore?: number | null;
  eligibilityStatus?: string | null;
  rationale?: string | null;
  status?: string;
  notes?: string;
  applicationUrl?: string | null;
  submissionChannel?: string;
  outcomeStage?: string;
  checklist?: ChecklistItem[];
}

export interface UpdateSavedOpportunityInput {
  status?: string;
  notes?: string;
  deadline?: string | null;
  applicationUrl?: string | null;
  submissionChannel?: string;
  outcomeStage?: string;
  checklist?: ChecklistItem[];
  prepPack?: ApplicationPrepPack;
  prepApproved?: boolean;
}

export interface AnalyzeOpportunityInput {
  url?: string | null;
  rawText?: string | null;
  saveToIndex?: boolean;
}

export type EligibilityOverrideAction =
  | "OVERRIDE_SHOW"
  | "REVOKE_OVERRIDE"
  | "DISMISS"
  | "RESTORE";

export interface EligibilityOverrideDto {
  id: string;
  userId: string;
  opportunityId: string;
  title: string;
  organization: string;
  originalOutcome: string;
  action: EligibilityOverrideAction;
  reason: string;
  createdAt: string;
}

export interface RecordEligibilityOverrideInput {
  opportunityId: string;
  title?: string;
  organization?: string;
  originalOutcome?: string;
  action: EligibilityOverrideAction;
  reason?: string;
}

export interface EligibilityAssessmentHistoryDto {
  id: string;
  opportunityId: string;
  title: string;
  organization: string;
  outcome: string;
  fitScore: number;
  completeness: string;
  schemaVersion: number;
  engineVersion: string;
  evaluatedAt: string;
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

function assertSubmissionChannel(value: string): SubmissionChannel {
  if ((SUBMISSION_CHANNELS as readonly string[]).includes(value)) {
    return value as SubmissionChannel;
  }
  throw new ServiceError(
    400,
    `submissionChannel must be one of: ${SUBMISSION_CHANNELS.join(", ")}.`,
    "VALIDATION_ERROR"
  );
}

function assertOutcomeStage(value: string): OutcomeStage {
  if ((OUTCOME_STAGES as readonly string[]).includes(value)) {
    return value as OutcomeStage;
  }
  throw new ServiceError(
    400,
    `outcomeStage must be one of: ${OUTCOME_STAGES.join(", ")}.`,
    "VALIDATION_ERROR"
  );
}

function sanitizeOptionalUrl(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!/^https?:\/\//i.test(trimmed) && !/^mailto:/i.test(trimmed)) {
    throw new ServiceError(
      400,
      "applicationUrl must start with http://, https://, or mailto:.",
      "VALIDATION_ERROR"
    );
  }
  return trimmed;
}

function parseChecklistJson(raw: string | null | undefined): ChecklistItem[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (item): item is ChecklistItem =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.label === "string" &&
          typeof item.done === "boolean"
      )
      .slice(0, 25);
  } catch {
    return [];
  }
}

function serializeChecklist(items: unknown): string {
  if (!Array.isArray(items)) {
    throw new ServiceError(
      400,
      "checklist must be an array of { id, label, done } items.",
      "VALIDATION_ERROR"
    );
  }

  const normalized: ChecklistItem[] = items
    .slice(0, 25)
    .map((entry, idx) => {
      if (!entry || typeof entry !== "object") {
        throw new ServiceError(
          400,
          "Each checklist item must be an object.",
          "VALIDATION_ERROR"
        );
      }
      const record = entry as Record<string, unknown>;
      const label =
        typeof record.label === "string" ? record.label.trim() : "";
      if (!label) {
        throw new ServiceError(
          400,
          "Checklist item label cannot be empty.",
          "VALIDATION_ERROR"
        );
      }
      const id =
        typeof record.id === "string" && record.id.trim()
          ? record.id.trim()
          : `step_${idx + 1}`;
      return {
        id,
        label,
        done: Boolean(record.done),
      };
    });

  return JSON.stringify(normalized);
}

function parsePrepPackJson(
  raw: string | null | undefined
): ApplicationPrepPack | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as ApplicationPrepPack;
    if (!parsed || typeof parsed !== "object" || !parsed.draft_text) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function toSavedOpportunityDto(row: {
  id: string;
  userId: string;
  title: string;
  organization: string;
  opportunityType?: string;
  deadline?: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
  opportunityId?: string | null;
  externalId?: string | null;
  lastOutcome?: string | null;
  descriptionSummary?: string | null;
  fitScore?: number | null;
  eligibilityStatus?: string | null;
  rationale?: string | null;
  status: string;
  notes?: string;
  applicationUrl?: string | null;
  submissionChannel?: string;
  submittedAt?: Date | string | null;
  outcomeStage?: string;
  checklistJson?: string;
  prepPackJson?: string | null;
  prepGeneratedAt?: Date | string | null;
  prepApproved?: boolean;
  prepApprovedAt?: Date | string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}): SavedOpportunityDto {
  const toIso = (val: Date | string | undefined | null): string => {
    if (!val) return new Date(0).toISOString();
    return val instanceof Date ? val.toISOString() : String(val);
  };

  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    organization: row.organization,
    opportunityType: row.opportunityType ?? "Internship",
    deadline: row.deadline ?? null,
    sourceUrl: row.sourceUrl ?? null,
    sourceName: row.sourceName ?? null,
    opportunityId: row.opportunityId ?? null,
    externalId: row.externalId ?? null,
    lastOutcome: row.lastOutcome ?? null,
    descriptionSummary: row.descriptionSummary ?? null,
    fitScore: row.fitScore ?? null,
    eligibilityStatus: row.eligibilityStatus ?? null,
    rationale: row.rationale ?? null,
    status: row.status,
    notes: row.notes ?? "",
    applicationUrl: row.applicationUrl ?? null,
    submissionChannel: row.submissionChannel ?? "web_form",
    submittedAt: row.submittedAt ? toIso(row.submittedAt) : null,
    outcomeStage: row.outcomeStage ?? "Pending",
    checklist: parseChecklistJson(row.checklistJson),
    prepPack: parsePrepPackJson(row.prepPackJson),
    prepGeneratedAt: row.prepGeneratedAt ? toIso(row.prepGeneratedAt) : null,
    prepApproved: Boolean(row.prepApproved),
    prepApprovedAt: row.prepApprovedAt ? toIso(row.prepApprovedAt) : null,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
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

const inFlightCollections = new Map<string, Promise<CollectionReport>>();
let lastRefreshedAt: string | null = null;
let lastSourceErrors: string[] = [];

export function getCatalogRefreshStatus(): CatalogRefreshMeta {
  return {
    last_refreshed_at: lastRefreshedAt,
    refreshing: inFlightCollections.size > 0,
    last_source_errors: [...lastSourceErrors],
  };
}

async function prepareCollectConfigForUser(
  userId: string,
  limitPerSource = 3,
  rssFeeds: string[] = []
) {
  const candidate = await loadReadyCandidatePayload(userId);
  const clampedLimit = Math.min(Math.max(Math.trunc(limitPerSource), 1), 10);

  const userSources = await listSourcesForUser(userId);
  const enabledBuiltinKeys = userSources
    .filter((src) => src.kind === "builtin" && src.enabled)
    .map((src) => src.key);
  const enabledTelegramChannels = Array.from(
    new Set(
      userSources
        .filter(
          (src) =>
            src.enabled &&
            (src.kind === "telegram" || isTelegramChannelUrl(src.url))
        )
        .map((src) => src.url)
    )
  );
  const enabledRssFeeds = userSources
    .filter(
      (src) =>
        src.kind === "rss" && src.enabled && !isTelegramChannelUrl(src.url)
    )
    .map((src) => src.url);
  const enabledWebpageUrls = Array.from(
    new Set(
      userSources
        .filter(
          (src) =>
            src.kind === "webpage" &&
            src.enabled &&
            !isTelegramChannelUrl(src.url)
        )
        .map((src) => src.url)
    )
  );

  const combinedFeeds = Array.from(
    new Set([
      ...enabledRssFeeds,
      ...rssFeeds.map((url) => url.trim()).filter(Boolean),
    ])
  );

  if (
    enabledBuiltinKeys.length === 0 &&
    combinedFeeds.length === 0 &&
    enabledTelegramChannels.length === 0 &&
    enabledWebpageUrls.length === 0
  ) {
    throw new ServiceError(
      400,
      "Enable at least one job source, Telegram channel, webpage, or custom RSS feed before collecting.",
      "NO_ACTIVE_SOURCES"
    );
  }

  return {
    candidate,
    clampedLimit,
    enabledBuiltinKeys,
    enabledTelegramChannels,
    enabledWebpageUrls,
    combinedFeeds,
  };
}

export async function collectForUser(
  userId: string,
  limitPerSource = 3,
  rssFeeds: string[] = []
): Promise<CollectionReport> {
  const {
    candidate,
    clampedLimit,
    enabledBuiltinKeys,
    enabledTelegramChannels,
    enabledWebpageUrls,
    combinedFeeds,
  } = await prepareCollectConfigForUser(userId, limitPerSource, rssFeeds);

  const lockKey = JSON.stringify({
    ownerScope: userId,
    builtins: [...enabledBuiltinKeys].sort(),
    feeds: [...combinedFeeds].sort(),
    telegram: [...enabledTelegramChannels].sort(),
    webpages: [...enabledWebpageUrls].sort(),
    limit: clampedLimit,
  });

  const existingJob = inFlightCollections.get(lockKey);
  if (existingJob) {
    return existingJob;
  }

  const runPromise = collectOpportunities(
    candidate,
    clampedLimit,
    combinedFeeds,
    enabledBuiltinKeys,
    enabledTelegramChannels,
    userId,
    enabledWebpageUrls
  )
    .then((report) => {
      lastRefreshedAt = new Date().toISOString();
      lastSourceErrors = Array.isArray(report.source_errors)
        ? [...report.source_errors]
        : [];
      return report;
    })
    .finally(() => {
      inFlightCollections.delete(lockKey);
    });

  inFlightCollections.set(lockKey, runPromise);
  return runPromise;
}

export async function prepareCollectStreamForUser(
  userId: string,
  limitPerSource = 3,
  rssFeeds: string[] = [],
  signal?: AbortSignal
) {
  const {
    candidate,
    clampedLimit,
    enabledBuiltinKeys,
    enabledTelegramChannels,
    enabledWebpageUrls,
    combinedFeeds,
  } = await prepareCollectConfigForUser(userId, limitPerSource, rssFeeds);

  const upstream = await streamCollectOpportunities(
    {
      candidate,
      limit_per_source: clampedLimit,
      rss_feeds: combinedFeeds,
      enabled_sources: enabledBuiltinKeys,
      ...(enabledTelegramChannels.length > 0
        ? { telegram_channels: enabledTelegramChannels }
        : {}),
      ...(enabledWebpageUrls.length > 0
        ? { webpage_urls: enabledWebpageUrls }
        : {}),
      user_id: userId,
    },
    signal
  );

  function finalizeOnDone(summary?: CollectionReport) {
    if (!summary) return;
    lastRefreshedAt = new Date().toISOString();
    lastSourceErrors = Array.isArray(summary.source_errors)
      ? [...summary.source_errors]
      : [];
  }

  return { upstream, finalizeOnDone };
}

async function recordAssessmentSnapshots(
  userId: string,
  profileSnapshot: unknown,
  snapshots: Array<{
    opportunityId: string;
    externalId?: string | null;
    sourceName?: string | null;
    title: string;
    organization: string;
    outcome: string;
    fitScore: number;
    completeness: string;
    schemaVersion: number;
    engineVersion: string;
    eligibilityReport: unknown;
    fitReport: unknown;
  }>
): Promise<void> {
  if (!prisma.eligibilityAssessmentRecord?.create || snapshots.length === 0) {
    return;
  }
  const profileJson = JSON.stringify(profileSnapshot);
  await Promise.all(
    snapshots.map((snap) =>
      prisma.eligibilityAssessmentRecord.create({
        data: {
          userId,
          opportunityId: snap.opportunityId,
          externalId: snap.externalId ?? null,
          sourceName: snap.sourceName ?? null,
          title: snap.title,
          organization: snap.organization,
          outcome: snap.outcome,
          fitScore: snap.fitScore,
          completeness: snap.completeness,
          schemaVersion: snap.schemaVersion,
          engineVersion: snap.engineVersion,
          profileSnapshotJson: profileJson,
          eligibilityReportJson: JSON.stringify(snap.eligibilityReport),
          fitReportJson: JSON.stringify(snap.fitReport ?? null),
        },
      })
    )
  );
}

function recommendationsToSnapshots(recs: OpportunityRecommendation[]) {
  return recs
    .filter((rec) => rec.eligibility)
    .map((rec) => ({
      opportunityId:
        rec.opportunity_id || `${rec.organization.toLowerCase()}::${rec.title.toLowerCase()}`,
      externalId: rec.external_id ?? null,
      sourceName: rec.source_name ?? null,
      title: rec.title,
      organization: rec.organization,
      outcome: rec.eligibility!.outcome,
      fitScore: rec.fit?.score ?? rec.relevance_score,
      completeness: rec.eligibility!.assessment_completeness,
      schemaVersion: rec.eligibility!.schema_version,
      engineVersion: rec.eligibility!.engine_version,
      eligibilityReport: rec.eligibility,
      fitReport: rec.fit ?? null,
    }));
}

export async function discoverForUser(
  userId: string,
  topK = 5
): Promise<DiscoveryResult> {
  const candidate = await loadReadyCandidatePayload(userId);
  const clampedTopK = Math.min(Math.max(Math.trunc(topK), 1), 10);
  const [result, overrides] = await Promise.all([
    discoverOpportunities(candidate, clampedTopK, userId),
    listActiveOverrides(userId),
  ]);
  const dismissed = new Set(overrides.dismissedOpportunityIds);
  const filteredRecs =
    dismissed.size > 0
      ? result.recommendations.filter(
          (rec) => !rec.opportunity_id || !dismissed.has(rec.opportunity_id)
        )
      : result.recommendations;

  await recordAssessmentSnapshots(
    userId,
    candidate,
    recommendationsToSnapshots(filteredRecs)
  );

  return {
    ...result,
    recommendations: filteredRecs,
  };
}

export async function prepareDiscoverStreamForUser(
  userId: string,
  topK = 5,
  signal?: AbortSignal
) {
  const candidate = await loadReadyCandidatePayload(userId);
  const clampedTopK = Math.min(Math.max(Math.trunc(topK), 1), 10);
  const upstream = await streamDiscoverOpportunities(
    candidate,
    clampedTopK,
    userId,
    signal
  );

  const collectedRecs: OpportunityRecommendation[] = [];

  function onRecommendation(rec: OpportunityRecommendation) {
    collectedRecs.push(rec);
  }

  async function finalizeOnDone() {
    if (collectedRecs.length === 0) return;
    await recordAssessmentSnapshots(
      userId,
      candidate,
      recommendationsToSnapshots(collectedRecs)
    );
  }

  return { upstream, onRecommendation, finalizeOnDone };
}

export async function prepareAnalyzeStreamForUser(
  userId: string,
  input: AnalyzeOpportunityInput,
  signal?: AbortSignal
) {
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
  const upstream = await streamAnalyzeOpportunity(
    {
      url: url || null,
      raw_text: rawText || null,
      candidate,
      save_to_index: Boolean(input.saveToIndex),
      user_id: userId,
    },
    signal
  );

  async function finalizeOnDone(summary?: UrlAnalysisResponse) {
    if (!summary?.is_opportunity || !summary.opportunity || !summary.assessment?.eligibility) {
      return;
    }
    const opp = summary.opportunity;
    const assess = summary.assessment;
    const elig = assess.eligibility!;
    await recordAssessmentSnapshots(userId, candidate, [
      {
        opportunityId:
          assess.opportunity_id ||
          opp.opportunity_id ||
          `${opp.organization.toLowerCase()}::${opp.title.toLowerCase()}`,
        externalId: assess.external_id ?? opp.external_id ?? null,
        sourceName: opp.source_name ?? summary.source_name ?? null,
        title: opp.title,
        organization: opp.organization,
        outcome: elig.outcome,
        fitScore: assess.fit?.score ?? 0,
        completeness: elig.assessment_completeness,
        schemaVersion: elig.schema_version,
        engineVersion: elig.engine_version,
        eligibilityReport: elig,
        fitReport: assess.fit ?? null,
      },
    ]);
  }

  return { upstream, finalizeOnDone };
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

  const analysis = await analyzeOpportunity({
    url: url || null,
    raw_text: rawText || null,
    candidate,
    save_to_index: Boolean(input.saveToIndex),
    user_id: userId,
  });

  if (analysis.is_opportunity && analysis.opportunity && analysis.assessment?.eligibility) {
    const opp = analysis.opportunity;
    const assess = analysis.assessment;
    const elig = assess.eligibility!;
    await recordAssessmentSnapshots(userId, candidate, [
      {
        opportunityId:
          assess.opportunity_id ||
          opp.opportunity_id ||
          `${opp.organization.toLowerCase()}::${opp.title.toLowerCase()}`,
        externalId: assess.external_id ?? opp.external_id ?? null,
        sourceName: opp.source_name ?? analysis.source_name ?? null,
        title: opp.title,
        organization: opp.organization,
        outcome: elig.outcome,
        fitScore: assess.fit?.score ?? 0,
        completeness: elig.assessment_completeness,
        schemaVersion: elig.schema_version,
        engineVersion: elig.engine_version,
        eligibilityReport: elig,
        fitReport: assess.fit ?? null,
      },
    ]);
  }

  return analysis;
}

export async function assessIndexedOpportunityForUser(
  userId: string,
  opportunity: OpportunitySchema
): Promise<AssessmentResult> {
  if (
    !opportunity ||
    typeof opportunity.title !== "string" ||
    !opportunity.title.trim() ||
    typeof opportunity.organization !== "string" ||
    !opportunity.organization.trim()
  ) {
    throw new ServiceError(
      400,
      "opportunity with title and organization is required.",
      "VALIDATION_ERROR"
    );
  }

  const profile = await getProfileForUser(userId);
  const candidate = toFastApiCandidatePayload(profile);
  const assessment = await assessOpportunity({
    candidate,
    opportunity,
  });

  if (assessment.eligibility) {
    await recordAssessmentSnapshots(userId, candidate, [
      {
        opportunityId:
          assessment.opportunity_id ||
          opportunity.opportunity_id ||
          `${opportunity.organization.toLowerCase()}::${opportunity.title.toLowerCase()}`,
        externalId: assessment.external_id ?? opportunity.external_id ?? null,
        sourceName: opportunity.source_name ?? null,
        title: opportunity.title,
        organization: opportunity.organization,
        outcome: assessment.eligibility.outcome,
        fitScore: assessment.fit?.score ?? 0,
        completeness: assessment.eligibility.assessment_completeness,
        schemaVersion: assessment.eligibility.schema_version,
        engineVersion: assessment.eligibility.engine_version,
        eligibilityReport: assessment.eligibility,
        fitReport: assessment.fit ?? null,
      },
    ]);
  }

  return assessment;
}

export async function listIndexedFeed(
  userId?: string
): Promise<IndexedOpportunitiesResponse> {
  const [feed, overrides] = await Promise.all([
    listIndexedOpportunities(userId),
    userId
      ? listActiveOverrides(userId)
      : Promise.resolve({ activeOpportunityIds: [], dismissedOpportunityIds: [], events: [] }),
  ]);
  const dismissed = new Set(overrides.dismissedOpportunityIds);
  const visible =
    dismissed.size > 0
      ? feed.opportunities.filter(
          (opp) => !opp.opportunity_id || !dismissed.has(opp.opportunity_id)
        )
      : feed.opportunities;
  return {
    ...feed,
    total: visible.length,
    opportunities: visible,
    catalog_meta: getCatalogRefreshStatus(),
  };
}

export function getCurrentEpochMs(): number {
  return Date.now();
}

export async function listSavedOpportunities(
  userId: string,
  statusFilter?: string | null,
  pagination?: { limit?: number; offset?: number }
): Promise<SavedOpportunityDto[]> {
  const status = statusFilter ? assertPipelineStatus(statusFilter) : undefined;
  const take =
    pagination?.limit !== undefined
      ? Math.min(Math.max(Math.trunc(pagination.limit), 1), 500)
      : 100;
  const skip =
    pagination?.offset !== undefined
      ? Math.max(Math.trunc(pagination.offset), 0)
      : 0;
  const rows = await prisma.savedOpportunity.findMany({
    where: {
      userId,
      ...(status ? { status } : {}),
    },
    orderBy: { updatedAt: "desc" },
    take,
    skip,
  });
  return rows.map(toSavedOpportunityDto);
}

export async function saveOpportunityForUser(
  userId: string,
  input: SaveOpportunityInput
): Promise<SavedOpportunityDto> {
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
  const submissionChannel = input.submissionChannel
    ? assertSubmissionChannel(input.submissionChannel)
    : "web_form";
  const outcomeStage = input.outcomeStage
    ? assertOutcomeStage(input.outcomeStage)
    : status === "Submitted"
      ? "Applied"
      : "Pending";
  const applicationUrl =
    input.applicationUrl !== undefined
      ? sanitizeOptionalUrl(input.applicationUrl)
      : null;
  const checklistJson =
    input.checklist !== undefined ? serializeChecklist(input.checklist) : "[]";

  const opportunityType = input.opportunityType?.trim() || "Internship";
  const notes = typeof input.notes === "string" ? input.notes : "";
  const submittedAt = status === "Submitted" ? new Date() : null;

  const row = await prisma.savedOpportunity.upsert({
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
      opportunityId: input.opportunityId ?? null,
      externalId: input.externalId ?? null,
      lastOutcome: input.lastOutcome ?? null,
      descriptionSummary: input.descriptionSummary ?? null,
      fitScore: typeof input.fitScore === "number" ? input.fitScore : null,
      eligibilityStatus: input.eligibilityStatus ?? null,
      rationale: input.rationale ?? null,
      status,
      notes,
      applicationUrl,
      submissionChannel,
      submittedAt,
      outcomeStage,
      checklistJson,
    },
    update: {
      opportunityType,
      deadline: input.deadline ?? undefined,
      sourceUrl: input.sourceUrl ?? undefined,
      sourceName: input.sourceName ?? undefined,
      opportunityId: input.opportunityId ?? undefined,
      externalId: input.externalId ?? undefined,
      lastOutcome: input.lastOutcome ?? undefined,
      descriptionSummary: input.descriptionSummary ?? undefined,
      fitScore: typeof input.fitScore === "number" ? input.fitScore : undefined,
      eligibilityStatus: input.eligibilityStatus ?? undefined,
      rationale: input.rationale ?? undefined,
      status,
      ...(input.notes !== undefined ? { notes } : {}),
      ...(input.applicationUrl !== undefined ? { applicationUrl } : {}),
      ...(input.submissionChannel !== undefined ? { submissionChannel } : {}),
      ...(input.outcomeStage !== undefined ? { outcomeStage } : {}),
      ...(input.checklist !== undefined ? { checklistJson } : {}),
    },
  });

  return toSavedOpportunityDto(row);
}

export async function getSavedOpportunity(
  userId: string,
  id: string
): Promise<SavedOpportunityDto> {
  const existing = await prisma.savedOpportunity.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    throw new ServiceError(404, "Saved opportunity not found.", "NOT_FOUND");
  }

  return toSavedOpportunityDto(existing);
}

export async function updateSavedOpportunity(
  userId: string,
  id: string,
  input: UpdateSavedOpportunityInput
): Promise<SavedOpportunityDto> {
  const existing = await prisma.savedOpportunity.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    throw new ServiceError(404, "Saved opportunity not found.", "NOT_FOUND");
  }

  const nextStatus =
    input.status !== undefined
      ? assertPipelineStatus(input.status)
      : existing.status;
  const nextNotes =
    input.notes !== undefined ? String(input.notes) : existing.notes;
  const nextDeadline =
    input.deadline !== undefined
      ? input.deadline?.trim() || null
      : existing.deadline;
  const nextApplicationUrl =
    input.applicationUrl !== undefined
      ? sanitizeOptionalUrl(input.applicationUrl)
      : existing.applicationUrl;
  const nextChannel =
    input.submissionChannel !== undefined
      ? assertSubmissionChannel(input.submissionChannel)
      : existing.submissionChannel;

  let nextOutcomeStage = existing.outcomeStage;
  if (input.outcomeStage !== undefined) {
    nextOutcomeStage = assertOutcomeStage(input.outcomeStage);
  } else if (nextStatus === "Submitted" && existing.outcomeStage === "Pending") {
    nextOutcomeStage = "Applied";
  }

  let nextSubmittedAt = existing.submittedAt;
  if (nextStatus === "Submitted" && !existing.submittedAt) {
    nextSubmittedAt = new Date();
  } else if (nextStatus !== "Submitted" && input.status !== undefined) {
    nextSubmittedAt = null;
  }

  const nextChecklistJson =
    input.checklist !== undefined
      ? serializeChecklist(input.checklist)
      : existing.checklistJson;

  let nextPrepPackJson = existing.prepPackJson;
  let nextPrepApproved = existing.prepApproved;
  let nextPrepApprovedAt = existing.prepApprovedAt;

  if (input.prepPack !== undefined) {
    if (!input.prepPack || typeof input.prepPack.draft_text !== "string") {
      throw new ServiceError(
        400,
        "prepPack must include draft_text.",
        "VALIDATION_ERROR"
      );
    }
    nextPrepPackJson = JSON.stringify(input.prepPack);
  }

  if (input.prepApproved !== undefined) {
    nextPrepApproved = Boolean(input.prepApproved);
    nextPrepApprovedAt = nextPrepApproved ? new Date() : null;
  }

  const updated = await prisma.savedOpportunity.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      notes: nextNotes,
      deadline: nextDeadline,
      applicationUrl: nextApplicationUrl,
      submissionChannel: nextChannel,
      outcomeStage: nextOutcomeStage,
      submittedAt: nextSubmittedAt,
      checklistJson: nextChecklistJson,
      prepPackJson: nextPrepPackJson,
      prepApproved: nextPrepApproved,
      prepApprovedAt: nextPrepApprovedAt,
    },
  });

  return toSavedOpportunityDto(updated);
}

async function loadPrepInputsForUser(
  userId: string,
  id: string,
  input: PrepareSavedOpportunityInput
) {
  const existing = await prisma.savedOpportunity.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    throw new ServiceError(404, "Saved opportunity not found.", "NOT_FOUND");
  }

  const profile = await getProfileForUser(userId);
  const candidate = toFastApiCandidatePayload(profile);
  const rawFormText =
    typeof input.formText === "string" && input.formText.trim()
      ? input.formText.trim()
      : null;
  const pastedIsUrl =
    rawFormText !== null && /^(?:https?:\/\/|mailto:)\S+$/i.test(rawFormText);
  const explicitAppUrl = sanitizeOptionalUrl(input.applicationUrl);
  const effectiveApplicationUrl =
    explicitAppUrl ?? (pastedIsUrl ? rawFormText : existing.applicationUrl);
  const formText = pastedIsUrl ? null : rawFormText;

  let eligibilityReport: EligibilityReport | null = null;
  if (prisma.eligibilityAssessmentRecord?.findFirst) {
    const snapshotWhere = existing.opportunityId
      ? { userId, opportunityId: existing.opportunityId }
      : {
        userId,
        title: existing.title,
        organization: existing.organization,
      };
    const latestAssessment = await prisma.eligibilityAssessmentRecord.findFirst({
      where: snapshotWhere,
      orderBy: { evaluatedAt: "desc" },
    });
    if (latestAssessment?.eligibilityReportJson) {
      try {
        const parsed = JSON.parse(
          latestAssessment.eligibilityReportJson
        ) as EligibilityReport;
        if (parsed && typeof parsed.outcome === "string") {
          eligibilityReport = parsed;
        }
      } catch {
        eligibilityReport = null;
      }
    }
  }

  return {
    existing,
    payload: {
      title: existing.title,
      organization: existing.organization,
      opportunity_type: existing.opportunityType,
      deadline: existing.deadline,
      application_url: effectiveApplicationUrl,
      source_url: existing.sourceUrl,
      description_summary: existing.descriptionSummary,
      form_text: formText,
      candidate,
      eligibility_report: eligibilityReport,
    },
  };
}

async function persistPreparedSavedOpportunity(
  existing: Awaited<ReturnType<typeof loadPrepInputsForUser>>["existing"],
  pack: ApplicationPrepPack,
  appendChecklistSteps = true
): Promise<SavedOpportunityDto> {
  const existingChecklist = parseChecklistJson(existing.checklistJson);
  let nextChecklist = existingChecklist;
  if (appendChecklistSteps && pack.action_steps.length > 0) {
    const existingLabels = new Set(
      existingChecklist.map((step) => step.label.trim().toLowerCase())
    );
    const additions: ChecklistItem[] = pack.action_steps
      .map((step) => step.trim())
      .filter((label) => label && !existingLabels.has(label.toLowerCase()))
      .slice(0, Math.max(0, 25 - existingChecklist.length))
      .map((label, idx) => ({
        id: `prep_${Date.now()}_${idx + 1}`,
        label,
        done: false,
      }));
    nextChecklist = [...existingChecklist, ...additions];
  }

  let nextAppUrl = existing.applicationUrl;
  const candidateTarget = pack.discovered_apply_url || pack.submission_target;
  if (!nextAppUrl && candidateTarget) {
    const target = candidateTarget.trim();
    if (/^https?:\/\//i.test(target)) {
      nextAppUrl = target;
    } else if (/^mailto:/i.test(target)) {
      nextAppUrl = target;
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      nextAppUrl = `mailto:${target}`;
    }
  }

  const nextChannel =
    pack.detected_channel && pack.detected_channel !== "unknown"
      ? pack.detected_channel
      : existing.submissionChannel;

  const updated = await prisma.savedOpportunity.update({
    where: { id: existing.id },
    data: {
      prepPackJson: JSON.stringify(pack),
      prepGeneratedAt: new Date(),
      prepApproved: false,
      prepApprovedAt: null,
      submissionChannel: nextChannel,
      applicationUrl: nextAppUrl,
      checklistJson: JSON.stringify(nextChecklist),
    },
  });

  return toSavedOpportunityDto(updated);
}

export async function prepareSavedOpportunity(
  userId: string,
  id: string,
  input: PrepareSavedOpportunityInput = {}
): Promise<SavedOpportunityDto> {
  const { existing, payload } = await loadPrepInputsForUser(userId, id, input);
  const pack = await prepareApplicationPack(payload);
  return persistPreparedSavedOpportunity(
    existing,
    pack,
    input.appendChecklistSteps !== false
  );
}

export async function prepareSavedOpportunityStream(
  userId: string,
  id: string,
  input: PrepareSavedOpportunityInput = {},
  signal?: AbortSignal
) {
  const { existing, payload } = await loadPrepInputsForUser(userId, id, input);
  const upstream = await streamPrepareApplicationPack(payload, signal);

  async function finalizeOnDone(pack?: ApplicationPrepPack) {
    if (!pack) return;
    await persistPreparedSavedOpportunity(
      existing,
      pack,
      input.appendChecklistSteps !== false
    );
  }

  return { upstream, finalizeOnDone };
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

const VALID_OVERRIDE_ACTIONS = new Set<EligibilityOverrideAction>([
  "OVERRIDE_SHOW",
  "REVOKE_OVERRIDE",
  "DISMISS",
  "RESTORE",
]);

export async function recordEligibilityOverride(
  userId: string,
  input: RecordEligibilityOverrideInput
): Promise<EligibilityOverrideDto> {
  const opportunityId =
    typeof input.opportunityId === "string" ? input.opportunityId.trim() : "";
  if (!opportunityId) {
    throw new ServiceError(400, "opportunityId is required.", "VALIDATION_ERROR");
  }
  if (!VALID_OVERRIDE_ACTIONS.has(input.action)) {
    throw new ServiceError(
      400,
      "action must be OVERRIDE_SHOW, REVOKE_OVERRIDE, DISMISS, or RESTORE.",
      "VALIDATION_ERROR"
    );
  }
  const isDismissFlow = input.action === "DISMISS" || input.action === "RESTORE";
  const originalOutcome =
    typeof input.originalOutcome === "string" && input.originalOutcome.trim()
      ? input.originalOutcome.trim()
      : isDismissFlow
        ? "DISMISSED"
        : "";
  if (!originalOutcome) {
    throw new ServiceError(400, "originalOutcome is required.", "VALIDATION_ERROR");
  }

  const created = await prisma.eligibilityOverrideEvent.create({
    data: {
      userId,
      opportunityId: opportunityId.slice(0, 128),
      title: (input.title ?? "").trim().slice(0, 200),
      organization: (input.organization ?? "").trim().slice(0, 200),
      originalOutcome: originalOutcome.slice(0, 64),
      action: input.action,
      reason: (input.reason ?? "").trim().slice(0, 500),
    },
  });

  if (input.action === "DISMISS") {
    try {
      await deleteOwnedOpportunity(opportunityId, userId);
    } catch {
      // Best-effort cleanup of user-owned rows; shared catalog items remain hidden via override event
    }
  }

  return {
    id: created.id,
    userId: created.userId,
    opportunityId: created.opportunityId,
    title: created.title,
    organization: created.organization,
    originalOutcome: created.originalOutcome,
    action: created.action as EligibilityOverrideAction,
    reason: created.reason,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function listActiveOverrides(userId: string): Promise<{
  activeOpportunityIds: string[];
  dismissedOpportunityIds: string[];
  events: EligibilityOverrideDto[];
}> {
  if (!prisma.eligibilityOverrideEvent?.findMany) {
    return { activeOpportunityIds: [], dismissedOpportunityIds: [], events: [] };
  }
  const rows = await prisma.eligibilityOverrideEvent.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 500,
  });
  if (!Array.isArray(rows)) {
    return { activeOpportunityIds: [], dismissedOpportunityIds: [], events: [] };
  }

  const latestShowByOpp = new Map<string, string>();
  const latestDismissByOpp = new Map<string, string>();
  const events: EligibilityOverrideDto[] = rows.map((row) => {
    if (
      (row.action === "OVERRIDE_SHOW" || row.action === "REVOKE_OVERRIDE") &&
      !latestShowByOpp.has(row.opportunityId)
    ) {
      latestShowByOpp.set(row.opportunityId, row.action);
    }
    if (
      (row.action === "DISMISS" || row.action === "RESTORE") &&
      !latestDismissByOpp.has(row.opportunityId)
    ) {
      latestDismissByOpp.set(row.opportunityId, row.action);
    }
    return {
      id: row.id,
      userId: row.userId,
      opportunityId: row.opportunityId,
      title: row.title,
      organization: row.organization,
      originalOutcome: row.originalOutcome,
      action: row.action as EligibilityOverrideAction,
      reason: row.reason,
      createdAt: row.createdAt.toISOString(),
    };
  });

  const activeOpportunityIds = Array.from(latestShowByOpp.entries())
    .filter(([, action]) => action === "OVERRIDE_SHOW")
    .map(([oppId]) => oppId);

  const dismissedOpportunityIds = Array.from(latestDismissByOpp.entries())
    .filter(([, action]) => action === "DISMISS")
    .map(([oppId]) => oppId);

  return { activeOpportunityIds, dismissedOpportunityIds, events };
}

export async function listAssessmentHistory(
  userId: string,
  opportunityId?: string
): Promise<EligibilityAssessmentHistoryDto[]> {
  if (!prisma.eligibilityAssessmentRecord?.findMany) {
    return [];
  }
  const rows = await prisma.eligibilityAssessmentRecord.findMany({
    where: {
      userId,
      ...(opportunityId ? { opportunityId } : {}),
    },
    orderBy: { evaluatedAt: "desc" },
    take: 50,
  });
  return rows.map((row) => ({
    id: row.id,
    opportunityId: row.opportunityId,
    title: row.title,
    organization: row.organization,
    outcome: row.outcome,
    fitScore: row.fitScore,
    completeness: row.completeness,
    schemaVersion: row.schemaVersion,
    engineVersion: row.engineVersion,
    evaluatedAt: row.evaluatedAt.toISOString(),
  }));
}
