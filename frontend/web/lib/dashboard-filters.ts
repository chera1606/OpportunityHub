import type { StatusToken } from "@/components/ui/status-pill";
import type { JobSourceDto } from "@/lib/services/source-service";
import type {
  DashboardFilterState,
  DashboardOpportunityItem,
} from "@/components/dashboard/types";

export const DEFAULT_FILTER_STATE: DashboardFilterState = {
  mode: "for_me",
  search: "",
  kpi: "ALL",
  opportunityType: "ALL",
  region: "ALL",
  remoteOnly: false,
  workMode: "ALL",
  eligibilityStatus: "ALL",
  sourceFilter: "ALL",
  experienceLevel: "ALL",
  educationLevel: "ALL",
  skillFilter: "ALL",
  deadlineFilter: "all",
  trustTier: "ALL",
  sort: "fit",
};

/**
 * Single source of truth mapping opportunity eligibility & deadline state
 * to Stage 1 StatusPill tokens with explicit Section 4E labels.
 */
export function resolveOpportunityOutcomeToken(
  item: Pick<
    DashboardOpportunityItem,
    "eligibilityOutcome" | "isEligibleFallback" | "deadlineStatus"
  >
): { token: StatusToken; label: string } {
  if (item.deadlineStatus === "EXPIRED") {
    return { token: "EXPIRED", label: "Expired" };
  }
  if (item.eligibilityOutcome === "ELIGIBLE") {
    return { token: "MATCHED", label: "Eligible" };
  }
  if (item.eligibilityOutcome === "POTENTIALLY_ELIGIBLE") {
    return { token: "NEEDS_CONFIRMATION", label: "Possibly eligible" };
  }
  if (item.eligibilityOutcome === "NEEDS_REVIEW") {
    return { token: "NEEDS_CONFIRMATION", label: "Needs your input" };
  }
  if (item.eligibilityOutcome === "NOT_ELIGIBLE") {
    return { token: "MISSING", label: "Not eligible" };
  }
  if (item.isEligibleFallback) {
    return { token: "MATCHED", label: "Eligible" };
  }
  return { token: "MISSING", label: "Not eligible" };
}

export function isClosingSoon(
  item: Pick<DashboardOpportunityItem, "deadlineStatus" | "daysRemaining">
): boolean {
  return (
    item.deadlineStatus === "ACTIVE" &&
    typeof item.daysRemaining === "number" &&
    item.daysRemaining >= 0 &&
    item.daysRemaining <= 7
  );
}

const NEW_POSTING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * "New" means recently collected by our pipeline (extracted_at), falling
 * back to the posting date when no collection timestamp exists.
 */
export function isNewlyCollected(
  item: Pick<DashboardOpportunityItem, "collectedAt" | "publishedAt">
): boolean {
  const collected = item.collectedAt ? Date.parse(item.collectedAt) : Number.NaN;
  if (Number.isFinite(collected)) {
    return Date.now() - collected < NEW_POSTING_WINDOW_MS;
  }
  const published = item.publishedAt ? Date.parse(item.publishedAt) : Number.NaN;
  return (
    Number.isFinite(published) &&
    Date.now() - published < NEW_POSTING_WINDOW_MS
  );
}

export function isItemRestricted(
  item: DashboardOpportunityItem,
  activeOverrideIds: ReadonlySet<string>
): boolean {
  const isBlocked =
    item.eligibilityOutcome === "NOT_ELIGIBLE" ||
    (!item.eligibilityOutcome && !item.isEligibleFallback);
  if (!isBlocked) return false;
  return !activeOverrideIds.has(item.id);
}

export function partitionOpportunities(
  items: DashboardOpportunityItem[],
  activeOverrideIds: ReadonlySet<string>
): {
  visible: DashboardOpportunityItem[];
  restricted: DashboardOpportunityItem[];
  eligibleCount: number;
  confirmCount: number;
  closingSoonCount: number;
  newCount: number;
} {
  const visible: DashboardOpportunityItem[] = [];
  const restricted: DashboardOpportunityItem[] = [];
  let eligibleCount = 0;
  let confirmCount = 0;
  let closingSoonCount = 0;
  let newCount = 0;

  for (const item of items) {
    if (isItemRestricted(item, activeOverrideIds)) {
      restricted.push(item);
      continue;
    }
    visible.push(item);
    const { token } = resolveOpportunityOutcomeToken(item);
    if (token === "MATCHED") eligibleCount += 1;
    if (token === "NEEDS_CONFIRMATION") confirmCount += 1;
    if (isClosingSoon(item)) closingSoonCount += 1;
    if (isNewlyCollected(item)) newCount += 1;
  }

  return {
    visible,
    restricted,
    eligibleCount,
    confirmCount,
    closingSoonCount,
    newCount,
  };
}

function extractTelegramHandle(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    const parts = parsed.pathname.split("/").filter(Boolean);
    const cleaned = parts[0]?.toLowerCase() === "s" ? parts.slice(1) : parts;
    return cleaned[0]?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

export function filterByMySources(
  items: DashboardOpportunityItem[],
  sources: JobSourceDto[]
): DashboardOpportunityItem[] {
  const enabled = sources.filter((s) => s.enabled);
  if (enabled.length === 0) return [];

  const builtinKeys = new Set(
    enabled
      .filter((s) => s.kind === "builtin")
      .map((s) => s.key.trim().toLowerCase())
  );

  const customMatchers = enabled
    .filter((s) => s.kind !== "builtin")
    .map((s) => {
      let host = "";
      try {
        host = new URL(s.url).hostname.replace(/^www\./, "").toLowerCase();
      } catch {
        host = "";
      }
      return {
        kind: s.kind,
        host,
        tgHandle: extractTelegramHandle(s.url),
      };
    });

  return items.filter((item) => {
    const src = (item.sourceName ?? "").trim().toLowerCase();
    if (src && builtinKeys.has(src)) return true;

    const itemUrl = (item.sourceUrl ?? "").toLowerCase();
    return customMatchers.some((m) => {
      if (m.kind === "telegram" && m.tgHandle) {
        return itemUrl.includes(m.tgHandle) || src === "telegram";
      }
      if (m.host && itemUrl.includes(m.host)) return true;
      return src === "rss" && m.kind === "rss";
    });
  });
}

export function filterAndSortOpportunities(
  visibleItems: DashboardOpportunityItem[],
  filters: DashboardFilterState
): DashboardOpportunityItem[] {
  const q = filters.search.trim().toLowerCase();

  const filtered = visibleItems.filter((item) => {
    const { token } = resolveOpportunityOutcomeToken(item);

    if (filters.kpi === "ELIGIBLE" && token !== "MATCHED") return false;
    if (
      filters.kpi === "NEEDS_CONFIRMATION" &&
      token !== "NEEDS_CONFIRMATION"
    ) {
      return false;
    }
    if (filters.kpi === "CLOSING_SOON" && !isClosingSoon(item)) return false;
    if (filters.kpi === "NEW" && !isNewlyCollected(item)) return false;

    if (
      filters.eligibilityStatus &&
      filters.eligibilityStatus !== "ALL" &&
      item.eligibilityOutcome !== filters.eligibilityStatus
    ) {
      return false;
    }

    if (
      filters.opportunityType !== "ALL" &&
      item.opportunityType.toLowerCase() !==
        filters.opportunityType.toLowerCase()
    ) {
      return false;
    }

    if (
      filters.region !== "ALL" &&
      item.region.toLowerCase() !== filters.region.toLowerCase() &&
      item.location.toLowerCase() !== filters.region.toLowerCase()
    ) {
      return false;
    }

    if (filters.remoteOnly && !item.isRemote) return false;
    if (filters.workMode === "remote" && !item.isRemote) return false;
    if (filters.workMode === "onsite" && item.isRemote) return false;

    if (
      filters.sourceFilter &&
      filters.sourceFilter !== "ALL" &&
      (item.sourceName ?? "").toLowerCase() !==
        filters.sourceFilter.toLowerCase()
    ) {
      return false;
    }

    if (filters.experienceLevel && filters.experienceLevel !== "ALL") {
      const years = item.minYearsExperience;
      if (filters.experienceLevel === "entry") {
        if (typeof years !== "number" || years > 1) return false;
      } else if (filters.experienceLevel === "mid") {
        if (typeof years !== "number" || years <= 1) return false;
      } else if (filters.experienceLevel === "unstated") {
        if (typeof years === "number") return false;
      }
    }

    if (filters.educationLevel && filters.educationLevel !== "ALL") {
      const levels = (item.requiredEducationLevels ?? []).map((l) =>
        l.toLowerCase()
      );
      if (!levels.includes(filters.educationLevel.toLowerCase())) return false;
    }

    if (filters.skillFilter && filters.skillFilter !== "ALL") {
      const target = filters.skillFilter.toLowerCase();
      const allSkills = [
        ...item.mandatorySkills,
        ...item.preferredSkills,
        ...item.matchedSkills,
        ...item.missingSkills,
      ].map((s) => s.toLowerCase());
      if (!allSkills.includes(target)) return false;
    }

    if (filters.deadlineFilter === "active" && item.deadlineStatus !== "ACTIVE") {
      return false;
    }
    if (filters.deadlineFilter === "closing_soon" && !isClosingSoon(item)) {
      return false;
    }
    if (
      filters.deadlineFilter === "rolling" &&
      item.deadlineStatus !== "NO_DEADLINE"
    ) {
      return false;
    }

    if (
      filters.trustTier !== "ALL" &&
      item.trustTier !== filters.trustTier
    ) {
      return false;
    }

    if (q) {
      const haystack = [
        item.title,
        item.organization,
        item.opportunityType,
        item.location,
        item.region,
        item.sourceName ?? "",
        item.descriptionSummary ?? "",
        item.reasoning,
        ...item.mandatorySkills,
        ...item.preferredSkills,
        ...item.matchedSkills,
        ...item.missingSkills,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  if (filters.sort === "fit") {
    sorted.sort((a, b) => b.fitScore - a.fitScore);
  } else if (filters.sort === "deadline") {
    sorted.sort((a, b) => {
      const da = a.daysRemaining ?? 99999;
      const db = b.daysRemaining ?? 99999;
      return da - db;
    });
  } else if (filters.sort === "newest") {
    sorted.sort((a, b) => {
      const ta = Date.parse(a.collectedAt ?? a.publishedAt ?? "") || 0;
      const tb = Date.parse(b.collectedAt ?? b.publishedAt ?? "") || 0;
      return tb - ta;
    });
  }

  return sorted;
}
