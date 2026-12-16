import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTER_STATE,
  filterAndSortOpportunities,
  filterByMySources,
  partitionOpportunities,
  resolveOpportunityOutcomeToken,
} from "@/lib/dashboard-filters";
import {
  applySnapshotsToCatalogItems,
  buildDashboardQueryString,
  formatFriendlyError,
  parseFiltersFromQuery,
  schemaToDashboardItem,
} from "@/lib/dashboard-mappers";
import { BrowserApiError } from "@/lib/api-browser";
import type { DashboardOpportunityItem } from "@/components/dashboard/types";
import type { JobSourceDto } from "@/lib/services/source-service";

const DEV_SHOWCASE_OPPORTUNITIES: DashboardOpportunityItem[] = [
  {
    id: "opp-eligible-1",
    opportunityId: "opp-eligible-1",
    title: "Backend Engineering Intern",
    organization: "Chapa Financial",
    opportunityType: "Internship",
    location: "Addis Ababa (Hybrid)",
    region: "Africa / Ethiopia",
    isRemote: false,
    deadline: "2026-12-11",
    deadlineStatus: "ACTIVE",
    daysRemaining: 5,
    sourceName: "telegram",
    sourceUrl: "https://t.me/freelance_ethio/108508",
    publishedAt: "2026-12-05T08:00:00Z",
    descriptionSummary:
      "Join our API payments team to build FastAPI services and PostgreSQL reconciliation jobs.",
    mandatorySkills: ["Python", "FastAPI", "SQL"],
    preferredSkills: ["Docker", "Redis"],
    matchedSkills: ["Python", "FastAPI", "SQL"],
    missingSkills: ["Docker"],
    fitScore: 0.88,
    fit: {
      score: 0.88,
      label: "High Alignment",
      components: {
        mandatory_skill_coverage: 1.0,
        preferred_skill_coverage: 0.5,
        semantic_similarity: 0.86,
        role_alignment: 0.92,
      },
      weights: {
        mandatory_skills: 0.45,
        preferred_skills: 0.2,
        semantic_similarity: 0.25,
        role_alignment: 0.1,
      },
      explanation: "Strong overlap across Python, FastAPI, and backend coursework.",
    },
    eligibilityOutcome: "ELIGIBLE",
    isEligibleFallback: true,
    eligibility: {
      outcome: "ELIGIBLE",
      assessment_completeness: "complete_structured",
      schema_version: 2,
      engine_version: "eligibility-engine-v1.0",
      summary: "All Tier-1 & Tier-2 criteria match your confirmed profile.",
      tier1_checks: [
        {
          requirement_id: "t1-grad",
          tier: "tier1_hard",
          category: "graduation_year",
          requirement_text: "Open to Class of 2027–2029 undergraduates",
          importance: "mandatory",
          status: "MATCHED",
          supporting_quote: "Currently enrolled students graduating between 2027 and 2029.",
          profile_field: "graduation_year",
          profile_state: "user_confirmed",
          reason: "Your Class of 2028 fits 2027–2029.",
          confidence: "high",
        },
      ],
      tier2_checks: [],
      tier3_checks: [],
      blocking_reasons: [],
      confirmation_prompts: [],
      conflict_warnings: [],
      completeness_warnings: [],
      audit_trail: [],
    },
    reasoning: "Matches your Python/FastAPI stack and 2028 graduation cohort.",
    trustTier: "COMMUNITY",
    scamWarnings: [],
  },
  {
    id: "opp-confirm-2",
    opportunityId: "opp-confirm-2",
    title: "Remote Full-Stack Apprentice",
    organization: "GlobalDev Labs",
    opportunityType: "Internship",
    location: "Remote",
    region: "Global",
    isRemote: true,
    deadline: null,
    deadlineStatus: "NO_DEADLINE",
    daysRemaining: null,
    sourceName: "remotive",
    sourceUrl: "https://remotive.com/remote-jobs/software-dev/example-2",
    publishedAt: "2026-12-04T12:00:00Z",
    descriptionSummary: "Build Next.js interfaces and API routes with TypeScript.",
    mandatorySkills: ["TypeScript", "React", "SQL"],
    preferredSkills: ["Tailwind CSS"],
    matchedSkills: ["TypeScript", "React"],
    missingSkills: ["SQL", "PostgreSQL"],
    fitScore: 0.74,
    fit: null,
    eligibilityOutcome: "POTENTIALLY_ELIGIBLE",
    isEligibleFallback: true,
    eligibility: {
      outcome: "POTENTIALLY_ELIGIBLE",
      assessment_completeness: "complete_structured",
      schema_version: 2,
      engine_version: "eligibility-engine-v1.0",
      summary: "Contract eligibility depends on confirming remote contractor eligibility.",
      tier1_checks: [
        {
          requirement_id: "t1-auth",
          tier: "tier1_hard",
          category: "work_authorization",
          requirement_text: "Independent contractor tax compliance",
          importance: "mandatory",
          status: "NEEDS_CONFIRMATION",
          supporting_quote: "Must be eligible to invoice as an independent contractor.",
          profile_field: "work_authorizations",
          profile_state: "missing",
          reason: "Work authorization status for Global remote contracting is unconfirmed.",
          confidence: "medium",
        },
      ],
      tier2_checks: [],
      tier3_checks: [],
      blocking_reasons: [],
      confirmation_prompts: ["Confirm remote contractor eligibility in Profile."],
      conflict_warnings: [],
      completeness_warnings: [],
      audit_trail: [],
    },
    reasoning: "Needs one profile confirmation before submitting.",
    trustTier: "OFFICIAL",
    scamWarnings: [],
  },
  {
    id: "opp-restricted-3",
    opportunityId: "opp-restricted-3",
    title: "EU Cloud Security Intern",
    organization: "EuroShield GmbH",
    opportunityType: "Internship",
    location: "Berlin, Germany",
    region: "Europe",
    isRemote: false,
    deadline: "2026-12-28",
    deadlineStatus: "ACTIVE",
    daysRemaining: 22,
    sourceName: "arbeitnow",
    sourceUrl: "https://arbeitnow.com/jobs/eu-cloud-3",
    publishedAt: "2026-12-03T10:00:00Z",
    descriptionSummary: "On-site security engineering internship in Berlin.",
    mandatorySkills: ["Python", "Linux"],
    preferredSkills: ["Kubernetes"],
    matchedSkills: ["Python", "Linux"],
    missingSkills: ["Kubernetes"],
    fitScore: 0.82,
    fit: null,
    eligibilityOutcome: "NOT_ELIGIBLE",
    isEligibleFallback: false,
    eligibility: {
      outcome: "NOT_ELIGIBLE",
      assessment_completeness: "complete_structured",
      schema_version: 2,
      engine_version: "eligibility-engine-v1.0",
      summary: "Requires existing EU work authorization without sponsorship.",
      tier1_checks: [
        {
          requirement_id: "t1-eu-wa",
          tier: "tier1_hard",
          category: "work_authorization",
          requirement_text: "EU work permit required (no visa sponsorship)",
          importance: "mandatory",
          status: "MISSING",
          supporting_quote:
            "Applicants must already hold valid EU work authorization; visa sponsorship is not offered.",
          profile_field: "work_authorizations",
          profile_state: "user_confirmed",
          reason: "Profile shows ET authorization without EU work permit.",
          confidence: "high",
        },
      ],
      tier2_checks: [],
      tier3_checks: [],
      blocking_reasons: ["Applicants must already hold valid EU work authorization."],
      confirmation_prompts: [],
      conflict_warnings: [],
      completeness_warnings: [],
      audit_trail: [],
    },
    reasoning: "Blocked by mandatory EU work authorization rule.",
    trustTier: "OFFICIAL",
    scamWarnings: [],
  },
];

describe("dashboard-filters", () => {
  it("partitions restricted NOT_ELIGIBLE items into the trap tray unless overridden", () => {
    const emptyOverrides = new Set<string>();
    const partitioned = partitionOpportunities(
      DEV_SHOWCASE_OPPORTUNITIES,
      emptyOverrides
    );

    expect(partitioned.visible).toHaveLength(2);
    expect(partitioned.restricted).toHaveLength(1);
    expect(partitioned.restricted[0].id).toBe("opp-restricted-3");
    expect(partitioned.eligibleCount).toBe(1);
    expect(partitioned.confirmCount).toBe(1);
    expect(partitioned.closingSoonCount).toBe(1);

    const withOverride = new Set<string>(["opp-restricted-3"]);
    const overridden = partitionOpportunities(
      DEV_SHOWCASE_OPPORTUNITIES,
      withOverride
    );
    expect(overridden.visible).toHaveLength(3);
    expect(overridden.restricted).toHaveLength(0);
  });

  it("applies KPI filters, trust tier, remote filter, and search consistently", () => {
    const { visible } = partitionOpportunities(
      DEV_SHOWCASE_OPPORTUNITIES,
      new Set()
    );

    const eligibleOnly = filterAndSortOpportunities(visible, {
      ...DEFAULT_FILTER_STATE,
      kpi: "ELIGIBLE",
    });
    expect(eligibleOnly).toHaveLength(1);
    expect(eligibleOnly[0].id).toBe("opp-eligible-1");

    const confirmOnly = filterAndSortOpportunities(visible, {
      ...DEFAULT_FILTER_STATE,
      kpi: "NEEDS_CONFIRMATION",
    });
    expect(confirmOnly).toHaveLength(1);
    expect(confirmOnly[0].id).toBe("opp-confirm-2");

    const closingSoonOnly = filterAndSortOpportunities(visible, {
      ...DEFAULT_FILTER_STATE,
      kpi: "CLOSING_SOON",
    });
    expect(closingSoonOnly).toHaveLength(1);
    expect(closingSoonOnly[0].id).toBe("opp-eligible-1");

    const remoteOfficial = filterAndSortOpportunities(visible, {
      ...DEFAULT_FILTER_STATE,
      remoteOnly: true,
      trustTier: "OFFICIAL",
      search: "typescript",
    });
    expect(remoteOfficial).toHaveLength(1);
    expect(remoteOfficial[0].id).toBe("opp-confirm-2");
  });

  it("sorts by Best fit, Closing soon, and Newest, and maps EXPIRED outcome token first", () => {
    const { visible } = partitionOpportunities(
      DEV_SHOWCASE_OPPORTUNITIES,
      new Set(["opp-restricted-3"])
    );

    const byFit = filterAndSortOpportunities(visible, {
      ...DEFAULT_FILTER_STATE,
      sort: "fit",
    });
    expect(byFit.map((i) => i.id)).toEqual([
      "opp-eligible-1",
      "opp-restricted-3",
      "opp-confirm-2",
    ]);

    const byDeadline = filterAndSortOpportunities(visible, {
      ...DEFAULT_FILTER_STATE,
      sort: "deadline",
    });
    expect(byDeadline.map((i) => i.id)).toEqual([
      "opp-eligible-1",
      "opp-restricted-3",
      "opp-confirm-2",
    ]);

    const byNewest = filterAndSortOpportunities(visible, {
      ...DEFAULT_FILTER_STATE,
      sort: "newest",
    });
    expect(byNewest.map((i) => i.id)).toEqual([
      "opp-eligible-1",
      "opp-confirm-2",
      "opp-restricted-3",
    ]);

    expect(
      resolveOpportunityOutcomeToken({
        eligibilityOutcome: "ELIGIBLE",
        isEligibleFallback: true,
        deadlineStatus: "EXPIRED",
      })
    ).toEqual({ token: "EXPIRED", label: "Expired" });
  });

  it("uses explicit eligibility outcome labels and separates fit score from eligibility", () => {
    expect(
      resolveOpportunityOutcomeToken({
        eligibilityOutcome: "ELIGIBLE",
        isEligibleFallback: false,
        deadlineStatus: "ACTIVE",
      })
    ).toEqual({ token: "MATCHED", label: "Eligible" });

    expect(
      resolveOpportunityOutcomeToken({
        eligibilityOutcome: "POTENTIALLY_ELIGIBLE",
        isEligibleFallback: true,
        deadlineStatus: "ACTIVE",
      })
    ).toEqual({ token: "NEEDS_CONFIRMATION", label: "Possibly eligible" });

    expect(
      resolveOpportunityOutcomeToken({
        eligibilityOutcome: "NOT_ELIGIBLE",
        isEligibleFallback: false,
        deadlineStatus: "ACTIVE",
      })
    ).toEqual({ token: "MISSING", label: "Not eligible" });

    expect(
      resolveOpportunityOutcomeToken({
        eligibilityOutcome: "NEEDS_REVIEW",
        isEligibleFallback: false,
        deadlineStatus: "ACTIVE",
      })
    ).toEqual({ token: "NEEDS_CONFIRMATION", label: "Needs your input" });
  });

  it("keeps unassessed catalog items honest and merges real snapshots cleanly", () => {
    const rawCatalog = schemaToDashboardItem({
      opportunity_id: "opp_cat_1",
      title: "Backend Intern",
      organization: "AddisCloud",
      opportunity_type: "internship",
      deadline: "2026-12-20",
      is_remote: true,
      location: "Remote",
      mandatory_skills: ["Python", "SQL"],
      preferred_skills: ["Docker"],
      target_graduation_years: [2027, 2028],
      required_education_levels: ["Undergraduate"],
      min_years_experience: 0,
      source_url: "https://remotive.com/jobs/1",
      source_name: "remotive",
      description_summary: "Build resilient Python APIs and PostgreSQL schemas.",
    });

    expect(rawCatalog.eligibilityOutcome).toBe("NEEDS_REVIEW");
    expect(rawCatalog.hasFitAssessment).toBe(false);
    expect(rawCatalog.fitScore).toBe(0);
    expect(rawCatalog.requiredEducationLevels).toEqual(["Undergraduate"]);

    // Searches inside descriptionSummary and filters by skill / experience / education
    const matchesDescription = filterAndSortOpportunities([rawCatalog], {
      ...DEFAULT_FILTER_STATE,
      search: "PostgreSQL",
      workMode: "remote",
      sourceFilter: "remotive",
      experienceLevel: "entry",
      educationLevel: "Undergraduate",
      skillFilter: "Python",
    });
    expect(matchesDescription).toHaveLength(1);

    const assessedSnapshot = {
      ...rawCatalog,
      fitScore: 0.91,
      hasFitAssessment: true,
      eligibilityOutcome: "ELIGIBLE" as const,
      isEligibleFallback: true,
      matchedSkills: ["Python", "SQL"],
      missingSkills: [],
      reasoning: "Matches your Python and SQL profile.",
    };
    const merged = applySnapshotsToCatalogItems([rawCatalog], [assessedSnapshot]);
    expect(merged[0].eligibilityOutcome).toBe("ELIGIBLE");
    expect(merged[0].hasFitAssessment).toBe(true);
    expect(merged[0].fitScore).toBe(0.91);
  });

  it("filters My Sources strictly by enabled user sources", () => {
    const remotiveItem = schemaToDashboardItem({
      title: "Python Engineer",
      organization: "RemCo",
      opportunity_type: "job",
      deadline: null,
      is_remote: true,
      location: "Remote",
      mandatory_skills: [],
      target_graduation_years: [],
      source_url: "https://remotive.com/jobs/12",
      source_name: "remotive",
      description_summary: null,
    });
    const arbeitItem = schemaToDashboardItem({
      title: "Frontend Dev",
      organization: "ArbeitCo",
      opportunity_type: "job",
      deadline: null,
      is_remote: false,
      location: "Berlin",
      mandatory_skills: [],
      target_graduation_years: [],
      source_url: "https://arbeitnow.com/jobs/34",
      source_name: "arbeitnow",
      description_summary: null,
    });
    const tgItem = schemaToDashboardItem({
      title: "Ethiopia Intern",
      organization: "LocalTech",
      opportunity_type: "internship",
      deadline: null,
      is_remote: false,
      location: "Addis Ababa",
      mandatory_skills: [],
      target_graduation_years: [],
      source_url: "https://t.me/s/freelance_ethio/108",
      source_name: "telegram",
      description_summary: null,
    });

    const userSources: JobSourceDto[] = [
      {
        id: "src1",
        key: "remotive",
        name: "Remotive",
        kind: "builtin",
        url: "https://remotive.com",
        enabled: true,
        updatedAt: "2026-12-07T00:00:00.000Z",
      },
      {
        id: "src2",
        key: "arbeitnow",
        name: "Arbeitnow",
        kind: "builtin",
        url: "https://arbeitnow.com",
        enabled: false,
        updatedAt: "2026-12-07T00:00:00.000Z",
      },
      {
        id: "src3",
        key: "tg_ethio",
        name: "Freelance Ethio",
        kind: "telegram",
        url: "https://t.me/s/freelance_ethio",
        enabled: true,
        updatedAt: "2026-12-07T00:00:00.000Z",
      },
    ];

    const filtered = filterByMySources(
      [remotiveItem, arbeitItem, tgItem],
      userSources
    );
    expect(filtered.map((i) => i.title)).toEqual([
      "Python Engineer",
      "Ethiopia Intern",
    ]);
  });

  it("round-trips dashboard filters, mode, selection, and inspector tab through URL query params", () => {
    const query = buildDashboardQueryString(
      {
        ...DEFAULT_FILTER_STATE,
        mode: "explore_all",
        search: "python",
        kpi: "CLOSING_SOON",
        remoteOnly: true,
        workMode: "remote",
        eligibilityStatus: "ELIGIBLE",
        sort: "deadline",
      },
      "opp-eligible-1",
      "analyze"
    );
    const parsed = parseFiltersFromQuery(new URLSearchParams(query));
    expect(parsed.filters.mode).toBe("explore_all");
    expect(parsed.filters.search).toBe("python");
    expect(parsed.filters.kpi).toBe("CLOSING_SOON");
    expect(parsed.filters.remoteOnly).toBe(true);
    expect(parsed.filters.workMode).toBe("remote");
    expect(parsed.filters.eligibilityStatus).toBe("ELIGIBLE");
    expect(parsed.filters.sort).toBe("deadline");
    expect(parsed.selectedId).toBe("opp-eligible-1");
    expect(parsed.tab).toBe("analyze");
  });

  it("round-trips the My Sources discovery mode through URL query params", () => {
    const parsed = parseFiltersFromQuery(
      new URLSearchParams("mode=my_sources&kpi=ELIGIBLE")
    );
    expect(parsed.filters.mode).toBe("my_sources");
    expect(parsed.filters.kpi).toBe("ELIGIBLE");

    const rebuilt = buildDashboardQueryString(parsed.filters, null, "inspector");
    expect(rebuilt).toContain("mode=my_sources");
    expect(rebuilt).toContain("kpi=ELIGIBLE");

    const reparsed = parseFiltersFromQuery(
      new URLSearchParams(rebuilt.replace(/^\?/, ""))
    );
    expect(reparsed.filters.mode).toBe("my_sources");
    expect(reparsed.filters.kpi).toBe("ELIGIBLE");
  });

  it("maps technical errors into plain-language actionable guidance", () => {
    const blocked = new BrowserApiError(400, "Raw stack message", "ACCESS_BLOCKED");
    expect(formatFriendlyError(blocked, "Fallback")).toContain(
      "Paste the job text instead"
    );
  });
});
