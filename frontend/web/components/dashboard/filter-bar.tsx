"use client";

import { useState, type RefObject } from "react";
import type { EligibilityOutcome } from "@/lib/types/ai";
import type {
  DashboardFilterState,
  ExperienceLevelFilter,
  SortKey,
  TrustTier,
  WorkModeFilter,
} from "@/components/dashboard/types";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";

const SELECT_CLS =
  "min-h-[44px] sm:min-h-[36px] w-full min-w-0 rounded-[6px] border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-base sm:text-xs text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";

function PrimaryFilterControls({
  filters,
  onChange,
  availableTypes,
}: {
  filters: DashboardFilterState;
  onChange: (next: DashboardFilterState) => void;
  availableTypes: string[];
}) {
  const workMode: WorkModeFilter =
    filters.workMode ?? (filters.remoteOnly ? "remote" : "ALL");

  return (
    <>
      <select
        aria-label="Opportunity type"
        value={filters.opportunityType}
        onChange={(e) =>
          onChange({ ...filters, opportunityType: e.target.value })
        }
        className={SELECT_CLS}
      >
        <option value="ALL">All types</option>
        {availableTypes.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>

      <select
        aria-label="Work mode"
        value={workMode}
        onChange={(e) => {
          const nextMode = e.target.value as WorkModeFilter;
          onChange({
            ...filters,
            workMode: nextMode,
            remoteOnly: nextMode === "remote",
          });
        }}
        className={SELECT_CLS}
      >
        <option value="ALL">Remote &amp; On-site</option>
        <option value="remote">Remote only</option>
        <option value="onsite">On-site / Hybrid</option>
      </select>

      <select
        aria-label="Eligibility status"
        value={filters.eligibilityStatus ?? "ALL"}
        onChange={(e) =>
          onChange({
            ...filters,
            eligibilityStatus: e.target.value as "ALL" | EligibilityOutcome,
          })
        }
        className={SELECT_CLS}
      >
        <option value="ALL">All eligibility</option>
        <option value="ELIGIBLE">ELIGIBLE</option>
        <option value="POTENTIALLY_ELIGIBLE">POTENTIALLY ELIGIBLE</option>
        <option value="NEEDS_REVIEW">NEEDS REVIEW</option>
        <option value="NOT_ELIGIBLE">NOT ELIGIBLE</option>
      </select>

      <select
        aria-label="Sort opportunities"
        value={filters.sort}
        onChange={(e) =>
          onChange({ ...filters, sort: e.target.value as SortKey })
        }
        className={SELECT_CLS}
      >
        <option value="fit">Sort: Best fit</option>
        <option value="deadline">Sort: Closing soon</option>
        <option value="newest">Sort: Newest</option>
      </select>
    </>
  );
}

function AdvancedFilterControls({
  filters,
  onChange,
  availableRegions,
  availableSources,
  availableEducationLevels,
  availableSkills,
}: {
  filters: DashboardFilterState;
  onChange: (next: DashboardFilterState) => void;
  availableRegions: string[];
  availableSources: string[];
  availableEducationLevels: string[];
  availableSkills: string[];
}) {
  return (
    <>
      <select
        aria-label="Filter by location or region"
        value={filters.region}
        onChange={(e) => onChange({ ...filters, region: e.target.value })}
        className={SELECT_CLS}
      >
        <option value="ALL">All locations</option>
        {availableRegions.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by source"
        value={filters.sourceFilter ?? "ALL"}
        onChange={(e) => onChange({ ...filters, sourceFilter: e.target.value })}
        className={SELECT_CLS}
      >
        <option value="ALL">All sources</option>
        {availableSources.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter by experience level"
        value={filters.experienceLevel ?? "ALL"}
        onChange={(e) =>
          onChange({
            ...filters,
            experienceLevel: e.target.value as ExperienceLevelFilter,
          })
        }
        className={SELECT_CLS}
      >
        <option value="ALL">Any experience</option>
        <option value="entry">Entry / 0–1 yr</option>
        <option value="mid">Mid / 2+ yrs</option>
        <option value="unstated">Experience unstated</option>
      </select>

      {availableEducationLevels.length > 0 ? (
        <select
          aria-label="Filter by education level"
          value={filters.educationLevel ?? "ALL"}
          onChange={(e) =>
            onChange({ ...filters, educationLevel: e.target.value })
          }
          className={SELECT_CLS}
        >
          <option value="ALL">Any education</option>
          {availableEducationLevels.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
      ) : null}

      {availableSkills.length > 0 ? (
        <select
          aria-label="Filter by required skill"
          value={filters.skillFilter ?? "ALL"}
          onChange={(e) =>
            onChange({ ...filters, skillFilter: e.target.value })
          }
          className={SELECT_CLS}
        >
          <option value="ALL">Any skill</option>
          {availableSkills.map((sk) => (
            <option key={sk} value={sk}>
              {sk}
            </option>
          ))}
        </select>
      ) : null}

      <select
        aria-label="Filter by deadline window"
        value={filters.deadlineFilter}
        onChange={(e) =>
          onChange({
            ...filters,
            deadlineFilter: e.target.value as DashboardFilterState["deadlineFilter"],
          })
        }
        className={SELECT_CLS}
      >
        <option value="all">All deadlines</option>
        <option value="active">Active deadline</option>
        <option value="closing_soon">Closing in 7 days</option>
        <option value="rolling">Rolling / No deadline</option>
      </select>

      <select
        aria-label="Filter by source trust tier"
        value={filters.trustTier}
        onChange={(e) =>
          onChange({
            ...filters,
            trustTier: e.target.value as "ALL" | TrustTier,
          })
        }
        className={SELECT_CLS}
      >
        <option value="ALL">All trust tiers</option>
        <option value="OFFICIAL">Official</option>
        <option value="COMMUNITY">Community</option>
        <option value="UNVERIFIED">Unverified</option>
      </select>
    </>
  );
}

export function FilterBar({
  filters,
  onChange,
  onReset,
  availableTypes,
  availableRegions,
  availableSources = [],
  availableEducationLevels = [],
  availableSkills = [],
  searchInputRef,
  mobileDrawerOpen,
  onMobileDrawerChange,
  embedded = false,
}: {
  filters: DashboardFilterState;
  onChange: (next: DashboardFilterState) => void;
  onReset: () => void;
  availableTypes: string[];
  availableRegions: string[];
  availableSources?: string[];
  availableEducationLevels?: string[];
  availableSkills?: string[];
  searchInputRef?: RefObject<HTMLInputElement | null>;
  mobileDrawerOpen?: boolean;
  onMobileDrawerChange?: (open: boolean) => void;
  embedded?: boolean;
}) {
  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);

  const isDrawerOpen = mobileDrawerOpen ?? internalDrawerOpen;
  const setDrawerOpen = onMobileDrawerChange ?? setInternalDrawerOpen;

  const activeChips: Array<{
    key: string;
    label: string;
    onClear: () => void;
  }> = [];

  if (filters.region !== "ALL") {
    activeChips.push({
      key: "region",
      label: `Location: ${filters.region}`,
      onClear: () => onChange({ ...filters, region: "ALL" }),
    });
  }
  if (filters.sourceFilter && filters.sourceFilter !== "ALL") {
    activeChips.push({
      key: "source",
      label: `Source: ${filters.sourceFilter}`,
      onClear: () => onChange({ ...filters, sourceFilter: "ALL" }),
    });
  }
  if (filters.experienceLevel && filters.experienceLevel !== "ALL") {
    activeChips.push({
      key: "exp",
      label: `Exp: ${filters.experienceLevel}`,
      onClear: () => onChange({ ...filters, experienceLevel: "ALL" }),
    });
  }
  if (filters.educationLevel && filters.educationLevel !== "ALL") {
    activeChips.push({
      key: "edu",
      label: `Edu: ${filters.educationLevel}`,
      onClear: () => onChange({ ...filters, educationLevel: "ALL" }),
    });
  }
  if (filters.skillFilter && filters.skillFilter !== "ALL") {
    activeChips.push({
      key: "skill",
      label: `Skill: ${filters.skillFilter}`,
      onClear: () => onChange({ ...filters, skillFilter: "ALL" }),
    });
  }
  if (filters.deadlineFilter !== "all") {
    activeChips.push({
      key: "deadline",
      label: `Deadline: ${filters.deadlineFilter.replace("_", " ")}`,
      onClear: () => onChange({ ...filters, deadlineFilter: "all" }),
    });
  }
  if (filters.trustTier !== "ALL") {
    activeChips.push({
      key: "trust",
      label: `Trust: ${filters.trustTier}`,
      onClear: () => onChange({ ...filters, trustTier: "ALL" }),
    });
  }

  const advancedCount = activeChips.length;

  const hasActiveFilter =
    filters.search.trim() !== "" ||
    filters.kpi !== "ALL" ||
    filters.opportunityType !== "ALL" ||
    filters.remoteOnly ||
    (filters.workMode && filters.workMode !== "ALL") ||
    (filters.eligibilityStatus && filters.eligibilityStatus !== "ALL") ||
    advancedCount > 0;

  return (
    <>
      <section
        aria-label="Search and filter opportunities"
        className={
          embedded
            ? "p-3.5 sm:p-4 space-y-2.5"
            : "lg:sticky lg:top-[64px] z-20 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2.5"
        }
      >
        {/* Row 1: Prominent Search + Filters Drawer Trigger + Clear */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.35-4.35" />
            </svg>
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Search opportunities by title, organization, skills, or description"
              value={filters.search}
              onChange={(e) => onChange({ ...filters, search: e.target.value })}
              placeholder="Search title, company, skill, or requirement quote..."
              className="min-h-[44px] sm:min-h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] pl-9 pr-10 py-1.5 text-base sm:text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            />
            {!filters.search ? (
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 items-center rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--ink-muted)]"
              >
                /
              </kbd>
            ) : null}
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setDrawerOpen(true)}
            className="min-h-[44px] sm:min-h-[38px] shrink-0"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              className="h-3.5 w-3.5 shrink-0"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75"
              />
            </svg>
            <span className="lg:hidden">Filters</span>
            <span className="hidden lg:inline">More filters</span>
            {advancedCount > 0 ? (
              <span className="tabular-mono rounded-[4px] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                {advancedCount}
              </span>
            ) : null}
          </Button>

          {hasActiveFilter ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onReset}
              className="min-h-[44px] sm:min-h-[38px] shrink-0"
            >
              Reset
            </Button>
          ) : null}
        </div>

        {/* Row 2 (Desktop): Strictly 4 Primary Controls inside even grid */}
        <div className="hidden lg:grid lg:grid-cols-4 gap-2 pt-2 border-t border-[var(--border)]">
          <PrimaryFilterControls
            filters={filters}
            onChange={onChange}
            availableTypes={availableTypes}
          />
        </div>

        {/* Dismissible Active Secondary Filter Pills */}
        {activeChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] text-[var(--ink-muted)] mr-1">
              Active filters:
            </span>
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
                title={`Remove ${chip.label}`}
              >
                <span>{chip.label}</span>
                <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <Drawer
        open={isDrawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filters & sort"
        subtitle="Narrow opportunities by location, source, skills, education, experience, and deadline"
        footer={
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" onClick={onReset}>
              Reset all
            </Button>
            <Button variant="primary" onClick={() => setDrawerOpen(false)}>
              Show results
            </Button>
          </div>
        }
      >
        <div className="grid gap-3">
          <div className="lg:hidden grid gap-3">
            <PrimaryFilterControls
              filters={filters}
              onChange={onChange}
              availableTypes={availableTypes}
            />
          </div>
          <AdvancedFilterControls
            filters={filters}
            onChange={onChange}
            availableRegions={availableRegions}
            availableSources={availableSources}
            availableEducationLevels={availableEducationLevels}
            availableSkills={availableSkills}
          />
        </div>
      </Drawer>
    </>
  );
}
