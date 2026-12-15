import { BrowserApiError } from "@/lib/api-browser";
import { getOpportunityIdentifier } from "@/lib/eligibility-ui";
import { DEFAULT_FILTER_STATE } from "@/lib/dashboard-filters";
import {
  inferScamWarnings,
  inferTrustTier,
} from "@/lib/trust-heuristics";
import type {
  DashboardFilterState,
  DashboardOpportunityItem,
  DiscoveryMode,
  KpiFilterKey,
  SortKey,
  TrustTier,
} from "@/components/dashboard/types";
import type { InspectorTab } from "@/components/dashboard/opportunity-inspector";
import type {
  AssessmentResult,
  EligibilityReport,
  FitAssessment,
  OpportunityRecommendation,
  OpportunitySchema,
  UrlAnalysisResponse,
} from "@/lib/types/ai";

export function makeOpportunityKey(title: string, organization: string): string {
  return `${title.trim().toLowerCase()}::${organization.trim().toLowerCase()}`;
}

function deriveRegion(location: string, isRemote: boolean): string {
  const lower = location.toLowerCase();
  if (
    lower.includes("ethiopia") ||
    lower.includes("addis") ||
    lower.includes("kenya") ||
    lower.includes("nigeria") ||
    lower.includes("africa")
  ) {
    return "Africa / Ethiopia";
  }
  if (
    lower.includes("germany") ||
    lower.includes("berlin") ||
    lower.includes("uk") ||
    lower.includes("london") ||
    lower.includes("europe") ||
    lower.includes("eu")
  ) {
    return "Europe";
  }
  if (
    lower.includes("usa") ||
    lower.includes("united states") ||
    lower.includes("canada")
  ) {
    return "North America";
  }
  return isRemote ? "Global" : "Other";
}

function extractEducationFromReport(
  report: EligibilityReport | null | undefined
): string[] {
  const checks = [
    ...(report?.tier1_checks ?? []),
    ...(report?.tier2_checks ?? []),
  ];
  return checks
    .filter((c) => c.category === "education_level")
    .map((c) =>
      c.requirement_text
        .replace(/^Required education:\s*/i, "")
        .replace(/^Education level:\s*/i, "")
        .trim()
    )
    .filter(Boolean);
}

export function recommendationToDashboardItem(
  rec: OpportunityRecommendation
): DashboardOpportunityItem {
  const id = getOpportunityIdentifier(
    rec.opportunity_id,
    rec.title,
    rec.organization
  );
  const trustTier = inferTrustTier(rec.source_name);
  return {
    id,
    opportunityId: rec.opportunity_id ?? id,
    externalId: rec.external_id ?? null,
    title: rec.title,
    organization: rec.organization,
    opportunityType: rec.opportunity_type || "Opportunity",
    location: rec.location || (rec.is_remote ? "Remote" : "Unspecified"),
    region: deriveRegion(rec.location || "", rec.is_remote),
    isRemote: rec.is_remote,
    deadline: rec.deadline,
    deadlineStatus: rec.deadline_status,
    daysRemaining: rec.days_remaining,
    sourceName: rec.source_name,
    sourceUrl: rec.source_url,
    collectedAt: new Date().toISOString(),
    descriptionSummary: rec.description_summary,
    mandatorySkills: rec.mandatory_skills,
    preferredSkills: rec.preferred_skills ?? [],
    matchedSkills: rec.matched_skills,
    missingSkills: rec.missing_skills,
    fitScore: rec.fit?.score ?? rec.relevance_score,
    hasFitAssessment: true,
    fit: rec.fit ?? null,
    eligibilityOutcome: rec.eligibility?.outcome ?? null,
    isEligibleFallback: rec.is_eligible,
    eligibility: rec.eligibility ?? null,
    reasoning: rec.reasoning,
    trustTier,
    scamWarnings: inferScamWarnings(rec.description_summary, trustTier),
    requiredEducationLevels: extractEducationFromReport(rec.eligibility),
    targetGraduationYears: rec.target_graduation_years,
    rawSchema: {
      opportunity_id: rec.opportunity_id ?? id,
      external_id: rec.external_id ?? null,
      title: rec.title,
      organization: rec.organization,
      opportunity_type: (rec.opportunity_type?.toLowerCase() ||
        "job") as OpportunitySchema["opportunity_type"],
      deadline: rec.deadline,
      is_remote: rec.is_remote,
      location: rec.location || "",
      mandatory_skills: rec.mandatory_skills,
      preferred_skills: rec.preferred_skills ?? [],
      target_graduation_years: rec.target_graduation_years,
      source_url: rec.source_url,
      source_name: rec.source_name,
      description_summary: rec.description_summary,
    },
  };
}

export function schemaToDashboardItem(
  opp: OpportunitySchema
): DashboardOpportunityItem {
  const id = getOpportunityIdentifier(
    opp.opportunity_id,
    opp.title,
    opp.organization
  );
  const trustTier = inferTrustTier(opp.source_name);
  return {
    id,
    opportunityId: opp.opportunity_id ?? id,
    externalId: opp.external_id ?? null,
    title: opp.title,
    organization: opp.organization,
    opportunityType: opp.opportunity_type || "Opportunity",
    location: opp.location || (opp.is_remote ? "Remote" : "Unspecified"),
    region: deriveRegion(opp.location || "", opp.is_remote),
    isRemote: opp.is_remote,
    deadline: opp.deadline,
    deadlineStatus: opp.deadline ? "ACTIVE" : "NO_DEADLINE",
    daysRemaining: null,
    sourceName: opp.source_name ?? null,
    sourceUrl: opp.source_url ?? null,
    publishedAt: opp.published_at ?? null,
    collectedAt: opp.extracted_at ?? null,
    descriptionSummary: opp.description_summary ?? null,
    mandatorySkills: opp.mandatory_skills ?? [],
    preferredSkills: opp.preferred_skills ?? [],
    matchedSkills: [],
    missingSkills: [],
    fitScore: 0,
    hasFitAssessment: false,
    fit: null,
    eligibilityOutcome: "NEEDS_REVIEW",
    isEligibleFallback: false,
    eligibility: null,
    reasoning:
      opp.description_summary ||
      "Catalog posting not yet evaluated against your profile.",
    trustTier,
    scamWarnings: inferScamWarnings(opp.description_summary, trustTier),
    employmentType: opp.employment_type ?? null,
    requiredEducationLevels: opp.required_education_levels ?? [],
    minYearsExperience: opp.min_years_experience ?? null,
    eligibleCountries: opp.eligible_countries ?? [],
    workAuthorizationRequired: opp.work_authorization_required ?? null,
    residencyRequired: opp.residency_required ?? null,
    targetGraduationYears: opp.target_graduation_years ?? [],
    rawSchema: opp,
  };
}

export function mergeAssessmentIntoItem(
  item: DashboardOpportunityItem,
  assessment: AssessmentResult
): DashboardOpportunityItem {
  return {
    ...item,
    opportunityId: assessment.opportunity_id ?? item.opportunityId,
    externalId: assessment.external_id ?? item.externalId,
    deadlineStatus: assessment.deadline_status || item.deadlineStatus,
    daysRemaining: assessment.days_remaining ?? item.daysRemaining,
    matchedSkills: assessment.matched_skills,
    missingSkills: assessment.missing_skills,
    fitScore: assessment.fit?.score ?? item.fitScore,
    hasFitAssessment: Boolean(assessment.fit),
    fit: assessment.fit ?? null,
    eligibilityOutcome:
      assessment.eligibility?.outcome ??
      (assessment.is_eligible ? "ELIGIBLE" : "NOT_ELIGIBLE"),
    isEligibleFallback: assessment.is_eligible,
    eligibility: assessment.eligibility ?? null,
    reasoning: assessment.verdict_summary || item.reasoning,
  };
}

export function analysisToDashboardItem(
  analysis: UrlAnalysisResponse
): DashboardOpportunityItem | null {
  if (!analysis.opportunity) return null;
  const opp = analysis.opportunity;
  const assess = analysis.assessment;
  const id = getOpportunityIdentifier(
    assess?.opportunity_id ?? opp.opportunity_id,
    opp.title,
    opp.organization
  );
  const srcName = opp.source_name ?? analysis.source_name;
  const trustTier = inferTrustTier(srcName);
  return {
    id,
    opportunityId: assess?.opportunity_id ?? opp.opportunity_id ?? id,
    externalId: assess?.external_id ?? opp.external_id ?? null,
    title: opp.title,
    organization: opp.organization,
    opportunityType: opp.opportunity_type || "Opportunity",
    location: opp.location || (opp.is_remote ? "Remote" : "Unspecified"),
    region: deriveRegion(opp.location || "", opp.is_remote),
    isRemote: opp.is_remote,
    deadline: opp.deadline,
    deadlineStatus:
      assess?.deadline_status ?? (opp.deadline ? "ACTIVE" : "NO_DEADLINE"),
    daysRemaining: assess?.days_remaining ?? null,
    sourceName: srcName,
    sourceUrl: opp.source_url,
    publishedAt: opp.published_at ?? null,
    collectedAt: opp.extracted_at ?? null,
    descriptionSummary: opp.description_summary,
    mandatorySkills: opp.mandatory_skills ?? [],
    preferredSkills: opp.preferred_skills ?? [],
    matchedSkills: assess?.matched_skills ?? [],
    missingSkills: assess?.missing_skills ?? [],
    fitScore: assess?.fit?.score ?? 0,
    hasFitAssessment: Boolean(assess?.fit),
    fit: assess?.fit ?? null,
    eligibilityOutcome: assess?.eligibility?.outcome ?? "NEEDS_REVIEW",
    isEligibleFallback: assess?.is_eligible ?? false,
    eligibility: assess?.eligibility ?? null,
    reasoning: assess?.verdict_summary ?? analysis.reason,
    trustTier,
    scamWarnings: inferScamWarnings(opp.description_summary, trustTier),
    employmentType: opp.employment_type ?? null,
    requiredEducationLevels: opp.required_education_levels ?? [],
    minYearsExperience: opp.min_years_experience ?? null,
    eligibleCountries: opp.eligible_countries ?? [],
    workAuthorizationRequired: opp.work_authorization_required ?? null,
    residencyRequired: opp.residency_required ?? null,
    targetGraduationYears: opp.target_graduation_years ?? [],
    rawSchema: opp,
  };
}

export interface SnapshotInput {
  opportunityId: string;
  externalId: string | null;
  sourceName: string | null;
  title: string;
  organization: string;
  outcome: string;
  fitScore: number | null;
  eligibilityReportJson: string;
  fitReportJson?: string | null;
  evaluatedAt: string;
  deadline?: string | null;
  sourceUrl?: string | null;
  daysRemaining?: number | null;
}

export function snapshotToDashboardItem(
  snap: SnapshotInput
): DashboardOpportunityItem {
  let report: EligibilityReport | null = null;
  try {
    const parsed = JSON.parse(snap.eligibilityReportJson) as EligibilityReport;
    if (parsed && typeof parsed.outcome === "string") {
      report = parsed;
    }
  } catch {
    report = null;
  }

  let fit: FitAssessment | null = null;
  if (snap.fitReportJson) {
    try {
      const parsedFit = JSON.parse(snap.fitReportJson) as FitAssessment | null;
      if (parsedFit && typeof parsedFit.score === "number") {
        fit = parsedFit;
      }
    } catch {
      fit = null;
    }
  }

  const trustTier = inferTrustTier(snap.sourceName);
  const matchedSkills = (report?.tier2_checks ?? [])
    .filter(
      (c) =>
        (c.category === "mandatory_skills" || c.category === "skill") &&
        c.status === "MATCHED"
    )
    .map((c) => c.requirement_text.replace(/^Required skill:\s*/i, ""));

  const missingSkills = (report?.tier2_checks ?? [])
    .filter(
      (c) =>
        (c.category === "mandatory_skills" || c.category === "skill") &&
        c.status === "MISSING"
    )
    .map((c) => c.requirement_text.replace(/^Required skill:\s*/i, ""));

  return {
    id: snap.opportunityId,
    opportunityId: snap.opportunityId,
    externalId: snap.externalId,
    title: snap.title,
    organization: snap.organization,
    opportunityType: "Opportunity",
    location: "Evaluated posting",
    region: "Global",
    isRemote: false,
    deadline: snap.deadline ?? null,
    deadlineStatus: snap.deadline ? "ACTIVE" : "NO_DEADLINE",
    daysRemaining: snap.daysRemaining ?? null,
    sourceName: snap.sourceName,
    sourceUrl: snap.sourceUrl ?? null,
    publishedAt: snap.evaluatedAt,
    collectedAt: snap.evaluatedAt,
    descriptionSummary: report?.summary ?? null,
    mandatorySkills: [...matchedSkills, ...missingSkills],
    preferredSkills: [],
    matchedSkills,
    missingSkills,
    fitScore: snap.fitScore ?? 0,
    hasFitAssessment: typeof snap.fitScore === "number",
    fit,
    eligibilityOutcome:
      (report?.outcome as DashboardOpportunityItem["eligibilityOutcome"]) ??
      (snap.outcome as DashboardOpportunityItem["eligibilityOutcome"]),
    isEligibleFallback: snap.outcome !== "NOT_ELIGIBLE",
    eligibility: report,
    reasoning: report?.summary ?? "Previously evaluated match.",
    trustTier,
    scamWarnings: inferScamWarnings(report?.summary, trustTier),
    requiredEducationLevels: extractEducationFromReport(report),
  };
}

export function applySnapshotsToCatalogItems(
  catalogItems: DashboardOpportunityItem[],
  snapshots: DashboardOpportunityItem[]
): DashboardOpportunityItem[] {
  if (snapshots.length === 0) return catalogItems;
  const byId = new Map<string, DashboardOpportunityItem>();
  const byKey = new Map<string, DashboardOpportunityItem>();
  for (const snap of snapshots) {
    byId.set(snap.id, snap);
    byKey.set(makeOpportunityKey(snap.title, snap.organization), snap);
  }
  return catalogItems.map((item) => {
    const match =
      byId.get(item.id) ??
      (item.opportunityId ? byId.get(item.opportunityId) : undefined) ??
      byKey.get(makeOpportunityKey(item.title, item.organization));
    if (!match) return item;
    return {
      ...item,
      matchedSkills: match.matchedSkills,
      missingSkills: match.missingSkills,
      fitScore: match.fitScore,
      hasFitAssessment: match.hasFitAssessment,
      fit: match.fit ?? item.fit,
      eligibilityOutcome: match.eligibilityOutcome,
      isEligibleFallback: match.isEligibleFallback,
      eligibility: match.eligibility ?? item.eligibility,
      reasoning: match.eligibility?.summary ?? match.reasoning,
    };
  });
}

export function formatFriendlyError(
  err: unknown,
  contextLabel: string
): string {
  if (err instanceof BrowserApiError) {
    if (err.rule === "ACCESS_BLOCKED") {
      return "That link could not be opened automatically. Paste the job text instead.";
    }
    if (err.rule === "SSRF_BLOCKED" || err.rule === "INVALID_URL") {
      return "Please enter a valid public http:// or https:// job link.";
    }
    if (err.code === "PROFILE_INCOMPLETE") {
      return "Add your target role or skills in Profile before running matching.";
    }
    if (err.code === "NO_ACTIVE_SOURCES") {
      return "Enable at least one job source on Job Sources before collecting.";
    }
    return err.message;
  }
  return `${contextLabel} Try again, or paste a single post directly.`;
}

export function parseFiltersFromQuery(params: URLSearchParams): {
  filters: DashboardFilterState;
  selectedId: string | null;
  tab: InspectorTab;
} {
  const modeRaw = params.get("mode");
  const mode: DiscoveryMode =
    modeRaw === "explore_all" || modeRaw === "my_sources"
      ? modeRaw
      : "for_me";
  const kpiRaw = params.get("kpi");
  const kpi: KpiFilterKey =
    kpiRaw === "ELIGIBLE" ||
    kpiRaw === "NEEDS_CONFIRMATION" ||
    kpiRaw === "CLOSING_SOON" ||
    kpiRaw === "NEW"
      ? kpiRaw
      : "ALL";
  const sortRaw = params.get("sort");
  const sort: SortKey =
    sortRaw === "deadline" || sortRaw === "newest" ? sortRaw : "fit";
  const deadlineRaw = params.get("deadline");
  const deadlineFilter =
    deadlineRaw === "active" ||
    deadlineRaw === "closing_soon" ||
    deadlineRaw === "rolling"
      ? deadlineRaw
      : "all";
  const trustRaw = params.get("trust");
  const trustTier: "ALL" | TrustTier =
    trustRaw === "OFFICIAL" ||
    trustRaw === "COMMUNITY" ||
    trustRaw === "UNVERIFIED"
      ? trustRaw
      : "ALL";
  const workRaw = params.get("work");
  const workMode =
    workRaw === "remote" || workRaw === "onsite" ? workRaw : "ALL";
  const eligRaw = params.get("elig");
  const eligibilityStatus =
    eligRaw === "ELIGIBLE" ||
    eligRaw === "POTENTIALLY_ELIGIBLE" ||
    eligRaw === "NEEDS_REVIEW" ||
    eligRaw === "NOT_ELIGIBLE"
      ? eligRaw
      : "ALL";

  const tab: InspectorTab =
    params.get("tab") === "analyze" ? "analyze" : "inspector";

  return {
    filters: {
      ...DEFAULT_FILTER_STATE,
      mode,
      search: params.get("q") ?? "",
      kpi,
      opportunityType: params.get("type") ?? "ALL",
      region: params.get("region") ?? "ALL",
      remoteOnly: params.get("remote") === "1",
      workMode,
      eligibilityStatus,
      sourceFilter: params.get("source") ?? "ALL",
      deadlineFilter,
      trustTier,
      sort,
    },
    selectedId: params.get("sel"),
    tab,
  };
}

export function buildDashboardQueryString(
  filters: DashboardFilterState,
  selectedId: string | null,
  tab: InspectorTab
): string {
  const params = new URLSearchParams();
  if (filters.mode && filters.mode !== "for_me") params.set("mode", filters.mode);
  if (filters.search.trim()) params.set("q", filters.search.trim());
  if (filters.kpi !== "ALL") params.set("kpi", filters.kpi);
  if (filters.opportunityType !== "ALL") params.set("type", filters.opportunityType);
  if (filters.region !== "ALL") params.set("region", filters.region);
  if (filters.remoteOnly) params.set("remote", "1");
  if (filters.workMode && filters.workMode !== "ALL") params.set("work", filters.workMode);
  if (filters.eligibilityStatus && filters.eligibilityStatus !== "ALL") {
    params.set("elig", filters.eligibilityStatus);
  }
  if (filters.sourceFilter && filters.sourceFilter !== "ALL") {
    params.set("source", filters.sourceFilter);
  }
  if (filters.deadlineFilter !== "all") params.set("deadline", filters.deadlineFilter);
  if (filters.trustTier !== "ALL") params.set("trust", filters.trustTier);
  if (filters.sort !== "fit") params.set("sort", filters.sort);
  if (selectedId) params.set("sel", selectedId);
  if (tab === "analyze") params.set("tab", "analyze");
  const str = params.toString();
  return str ? `?${str}` : "";
}
