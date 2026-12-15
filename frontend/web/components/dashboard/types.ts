import type {
  EligibilityOutcome,
  EligibilityReport,
  FitAssessment,
  OpportunitySchema,
} from "@/lib/types/ai";
import type { StatusToken } from "@/components/ui/status-pill";

export type TrustTier = "OFFICIAL" | "COMMUNITY" | "UNVERIFIED";

export type DiscoveryMode = "for_me" | "explore_all" | "my_sources";

export type KpiFilterKey =
  | "ALL"
  | "ELIGIBLE"
  | "NEEDS_CONFIRMATION"
  | "CLOSING_SOON"
  | "NEW";

export type SortKey = "fit" | "deadline" | "newest";

export type WorkModeFilter = "ALL" | "remote" | "onsite";

export type ExperienceLevelFilter = "ALL" | "entry" | "mid" | "unstated";

export interface DashboardFilterState {
  mode?: DiscoveryMode;
  search: string;
  kpi: KpiFilterKey;
  opportunityType: string;
  region: string;
  remoteOnly: boolean;
  workMode?: WorkModeFilter;
  eligibilityStatus?: "ALL" | EligibilityOutcome;
  sourceFilter?: string;
  experienceLevel?: ExperienceLevelFilter;
  educationLevel?: string;
  skillFilter?: string;
  deadlineFilter: "all" | "active" | "closing_soon" | "rolling";
  trustTier: "ALL" | TrustTier;
  sort: SortKey;
}

export interface DashboardOpportunityItem {
  id: string;
  opportunityId?: string | null;
  externalId?: string | null;
  title: string;
  organization: string;
  opportunityType: string;
  location: string;
  region: string;
  isRemote: boolean;
  deadline: string | null;
  deadlineStatus: string;
  daysRemaining: number | null;
  sourceName: string | null;
  sourceUrl: string | null;
  publishedAt?: string | null;
  collectedAt?: string | null;
  descriptionSummary: string | null;
  mandatorySkills: string[];
  preferredSkills: string[];
  matchedSkills: string[];
  missingSkills: string[];
  fitScore: number;
  hasFitAssessment?: boolean;
  fit: FitAssessment | null;
  eligibilityOutcome: EligibilityOutcome | null;
  isEligibleFallback: boolean;
  eligibility: EligibilityReport | null;
  reasoning: string;
  trustTier: TrustTier;
  scamWarnings: string[];
  employmentType?: string | null;
  requiredEducationLevels?: string[];
  minYearsExperience?: number | null;
  eligibleCountries?: string[];
  workAuthorizationRequired?: string | null;
  residencyRequired?: string | null;
  targetGraduationYears?: number[];
  rawSchema?: OpportunitySchema | null;
}

export interface UpcomingDeadlineItem {
  id: string;
  title: string;
  organization: string;
  deadline: string;
  daysRemaining: number;
  outcomeToken: StatusToken;
}

export interface TopSkillGap {
  skill: string;
  missingCount: number;
  targetRoles: string;
}

export interface PipelineSnapshotData {
  discovered: number;
  ready: number;
  submitted: number;
  nextActionLabel: string;
}

export interface DashboardSecondaryData {
  upcomingDeadlines: UpcomingDeadlineItem[];
  topSkillGaps: TopSkillGap[];
  pipelineSnapshot: PipelineSnapshotData;
}
