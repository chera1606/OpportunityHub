import type {
  AssessmentCompleteness,
  CriterionStatus,
  EligibilityOutcome,
  FitAssessment,
} from "@/lib/types/ai";

export interface OutcomeBadgeStyle {
  label: string;
  className: string;
}

export function getOutcomeBadge(
  outcome?: EligibilityOutcome | null,
  fallbackEligible?: boolean | null
): OutcomeBadgeStyle {
  if (outcome === "ELIGIBLE") {
    return {
      label: "Eligible",
      className: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    };
  }
  if (outcome === "POTENTIALLY_ELIGIBLE") {
    return {
      label: "Potentially Eligible",
      className: "bg-amber-50 text-amber-800 border border-amber-200",
    };
  }
  if (outcome === "NEEDS_REVIEW") {
    return {
      label: "Needs Review",
      className: "bg-orange-50 text-orange-800 border border-orange-200",
    };
  }
  if (outcome === "NOT_ELIGIBLE") {
    return {
      label: "Not Eligible",
      className: "bg-rose-50 text-rose-700 border border-rose-200",
    };
  }
  if (fallbackEligible === true) {
    return {
      label: "Eligible",
      className: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    };
  }
  if (fallbackEligible === false) {
    return {
      label: "Not Eligible",
      className: "bg-rose-50 text-rose-700 border border-rose-200",
    };
  }
  return {
    label: "Unassessed",
    className: "bg-slate-100 text-slate-700 border border-slate-200",
  };
}

export function getCompletenessLabel(
  completeness?: AssessmentCompleteness | null
): { label: string; className: string } | null {
  if (!completeness || completeness === "complete_structured") {
    return null;
  }
  if (completeness === "legacy_minimal") {
    return {
      label: "Legacy / Incomplete Data",
      className: "bg-slate-100 text-slate-700 border border-slate-300",
    };
  }
  return {
    label: "Partial Extraction",
    className: "bg-amber-50 text-amber-700 border border-amber-200",
  };
}

export function getCriterionBadgeClass(status: CriterionStatus): string {
  switch (status) {
    case "MATCHED":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "MISSING":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "CONFLICT":
      return "bg-orange-50 text-orange-800 border-orange-200";
    case "NEEDS_CONFIRMATION":
    case "UNVERIFIED":
      return "bg-amber-50 text-amber-800 border-amber-200";
    default:
      return "bg-slate-50 text-slate-600 border-slate-200";
  }
}

export function formatFitBadge(
  fit?: FitAssessment | null,
  fallbackScore?: number | null
): string {
  if (fit) {
    return `Fit ${fit.score.toFixed(2)} (${fit.label})`;
  }
  if (typeof fallbackScore === "number") {
    return `Similarity ${fallbackScore.toFixed(2)}`;
  }
  return "Fit Unscored";
}

export function getOpportunityIdentifier(
  opportunityId: string | null | undefined,
  title: string,
  organization: string
): string {
  if (opportunityId && opportunityId.trim()) {
    return opportunityId.trim();
  }
  return `${organization.trim().toLowerCase()}::${title.trim().toLowerCase()}`;
}
