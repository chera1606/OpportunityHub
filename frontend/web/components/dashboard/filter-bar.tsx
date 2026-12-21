"use client";

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type {
  DashboardFilterState,
  ExperienceLevelFilter,
  TrustTier,
  WorkModeFilter,
} from "@/components/dashboard/types";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";

const SELECT_CLS =
  "min-h-[44px] sm:min-h-[40px] w-full min-w-0 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-base sm:text-xs text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";

function FilterSection({
  title,
  activeCount,
  defaultOpen,
  children,
}: {
  title: string;
  activeCount: number;
  defaultOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const sectionId = `filter-section-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <div className="space-y-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={sectionId}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-[6px] px-1 py-1 text-left transition-colors duration-150 hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
          {title}
        </span>
        <span className="flex items-center gap-1.5">
          {activeCount > 0 ? (
            <span className="tabular-mono rounded-[6px] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--accent)]">
              {activeCount}
            </span>
          ) : null}
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            className={`h-3 w-3 text-[var(--ink-muted)] transition-transform duration-150 ${open ? "rotate-90" : ""}`}
          >
            <path d="m6 4 4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      {open ? (
        <div id={sectionId} className="grid gap-3 pt-1">
          {children}
        </div>
      ) : null}
    </div>
  );
}

function FilterControls({
  filters,
  onChange,
  availableTypes,
  availableRegions,
  availableSources,
  availableEducationLevels,
  availableSkills,
}: {
  filters: DashboardFilterState;
  onChange: (next: DashboardFilterState) => void;
  availableTypes: string[];
  availableRegions: string[];
  availableSources: string[];
  availableEducationLevels: string[];
  availableSkills: string[];
}) {
  const workMode: WorkModeFilter =
    filters.workMode ?? (filters.remoteOnly ? "remote" : "ALL");

  const basicsActive = [
    filters.opportunityType !== "ALL",
    workMode !== "ALL",
    filters.deadlineFilter !== "all",
    filters.region !== "ALL",
  ].filter(Boolean).length;
  const requirementsActive = [
    Boolean(filters.experienceLevel && filters.experienceLevel !== "ALL"),
    Boolean(filters.educationLevel && filters.educationLevel !== "ALL"),
    Boolean(filters.skillFilter && filters.skillFilter !== "ALL"),
  ].filter(Boolean).length;
  const sourceActive = [
    Boolean(filters.sourceFilter && filters.sourceFilter !== "ALL"),
    filters.trustTier !== "ALL",
  ].filter(Boolean).length;

  return (
    <div className="space-y-4">
      <FilterSection title="Basics" activeCount={basicsActive} defaultOpen>
      <div className="space-y-1">
        <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
          Type
        </label>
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
      </div>

      <div className="space-y-1">
        <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
          Work mode
        </label>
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
      </div>

      <div className="space-y-1">
        <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
          Deadline
        </label>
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
          <option value="all">Any deadline</option>
          <option value="closing_soon">Closing within 7 days</option>
          <option value="rolling">Rolling</option>
          <option value="hide_expired">Hide expired</option>
        </select>
      </div>

      <div className="space-y-1">
        <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
          Location
        </label>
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
      </div>
      </FilterSection>

      <FilterSection
        title="Requirements"
        activeCount={requirementsActive}
        defaultOpen={requirementsActive > 0}
      >
      <div className="space-y-1">
        <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
          Experience
        </label>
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
      </div>

      {availableEducationLevels.length > 0 ? (
        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
            Education
          </label>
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
        </div>
      ) : null}

      {availableSkills.length > 0 ? (
        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
            Skill
          </label>
          <select
            aria-label="Filter by skill"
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
        </div>
      ) : null}
      </FilterSection>

      <FilterSection
        title="Source"
        activeCount={sourceActive}
        defaultOpen={sourceActive > 0}
      >
      {availableSources.length > 0 ? (
        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
            Source
          </label>
          <select
            aria-label="Filter by source"
            value={filters.sourceFilter ?? "ALL"}
            onChange={(e) =>
              onChange({ ...filters, sourceFilter: e.target.value })
            }
            className={SELECT_CLS}
          >
            <option value="ALL">All sources</option>
            {availableSources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="space-y-1">
        <label className="block text-[11px] font-medium text-[var(--ink-muted)]">
          Source trust
        </label>
        <select
          aria-label="Filter by source trust tier"
          value={filters.trustTier}
          onChange={(e) =>
            onChange({ ...filters, trustTier: e.target.value as TrustTier })
          }
          className={SELECT_CLS}
        >
          <option value="ALL">All trust tiers</option>
          <option value="OFFICIAL">Official</option>
          <option value="COMMUNITY">Community</option>
          <option value="UNVERIFIED">Unverified</option>
        </select>
      </div>
      </FilterSection>
    </div>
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
  chipsRow,
  filteredCount,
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
  chipsRow?: ReactNode;
  filteredCount?: number | null;
}) {
  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverTriggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const isDrawerOpen = mobileDrawerOpen ?? internalDrawerOpen;
  const setDrawerOpen = onMobileDrawerChange ?? setInternalDrawerOpen;

  useEffect(() => {
    if (!popoverOpen) return;
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        popoverTriggerRef.current &&
        !popoverTriggerRef.current.contains(target)
      ) {
        setPopoverOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPopoverOpen(false);
        popoverTriggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [popoverOpen]);

  const workMode: WorkModeFilter =
    filters.workMode ?? (filters.remoteOnly ? "remote" : "ALL");

  const activeChips: Array<{
    key: string;
    label: string;
    onClear: () => void;
  }> = [];

  if (filters.opportunityType !== "ALL") {
    activeChips.push({
      key: "type",
      label: `Type: ${filters.opportunityType}`,
      onClear: () => onChange({ ...filters, opportunityType: "ALL" }),
    });
  }
  if (workMode !== "ALL") {
    activeChips.push({
      key: "workMode",
      label: workMode === "remote" ? "Remote only" : "On-site / Hybrid",
      onClear: () =>
        onChange({ ...filters, workMode: "ALL", remoteOnly: false }),
    });
  }
  if (filters.deadlineFilter !== "all") {
    activeChips.push({
      key: "deadline",
      label: `Deadline: ${filters.deadlineFilter.replace("_", " ")}`,
      onClear: () => onChange({ ...filters, deadlineFilter: "all" }),
    });
  }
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
  if (filters.trustTier !== "ALL") {
    activeChips.push({
      key: "trust",
      label: `Trust: ${filters.trustTier}`,
      onClear: () => onChange({ ...filters, trustTier: "ALL" }),
    });
  }

  const filterCount = activeChips.length;
  const hasActiveFilter =
    filters.search.trim() !== "" ||
    filters.kpi !== "ALL" ||
    (filters.eligibilityStatus && filters.eligibilityStatus !== "ALL") ||
    filterCount > 0;

  return (
    <div className="space-y-2">
      {/* Sticky Chips + Search Row ONLY */}
      <section
        aria-label="Search and filter opportunities"
        className="sticky top-14 z-20 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 sm:px-4 space-y-2"
      >
        {chipsRow}

        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]"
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
              placeholder="Search title, company, or skill..."
              className="min-h-[44px] sm:min-h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] pl-9 pr-9 py-1.5 text-base sm:text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            />
            {!filters.search ? (
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 items-center rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--ink-muted)]"
              >
                /
              </kbd>
            ) : null}
          </div>

          {/* Mobile Drawer Trigger */}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setDrawerOpen(true)}
            className="lg:hidden min-h-[44px] shrink-0"
          >
            <span>Filters</span>
            {filterCount > 0 ? (
              <span className="tabular-mono rounded-[6px] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                {filterCount}
              </span>
            ) : null}
          </Button>

          {/* Desktop Popover Trigger */}
          <div className="hidden lg:block relative shrink-0">
            <Button
              ref={popoverTriggerRef}
              variant="secondary"
              size="sm"
              aria-haspopup="dialog"
              aria-expanded={popoverOpen}
              onClick={() => setPopoverOpen((prev) => !prev)}
              className="min-h-[40px]"
            >
              <span>Filters</span>
              {filterCount > 0 ? (
                <span className="tabular-mono rounded-[6px] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                  {filterCount}
                </span>
              ) : null}
            </Button>

            {popoverOpen ? (
              <div
                ref={popoverRef}
                role="dialog"
                aria-label="Filter opportunities"
                className="absolute right-0 top-12 z-30 w-80 max-w-[calc(100vw-2rem)] max-h-[70vh] overflow-y-auto rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-4 shadow-[var(--shadow-overlay)] space-y-4"
              >
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    Filters
                  </span>
                  <button
                    type="button"
                    onClick={() => setPopoverOpen(false)}
                    className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  >
                    Done
                  </button>
                </div>
                <FilterControls
                  filters={filters}
                  onChange={onChange}
                  availableTypes={availableTypes}
                  availableRegions={availableRegions}
                  availableSources={availableSources}
                  availableEducationLevels={availableEducationLevels}
                  availableSkills={availableSkills}
                />
              </div>
            ) : null}
          </div>

          {hasActiveFilter ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onReset}
              className="min-h-[44px] sm:min-h-[40px] shrink-0"
            >
              Reset
            </Button>
          ) : null}
        </div>

        {hasActiveFilter && filteredCount === 0 ? (
          <p
            role="status"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-secondary)]"
          >
            <span>No opportunities match your current filters.</span>
            <button
              type="button"
              onClick={onReset}
              className="rounded-[6px] font-semibold text-[var(--accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              Clear filters
            </button>
          </p>
        ) : null}
      </section>

      {/* Active Filter Chips (scroll with content, outside sticky bar) */}
      {activeChips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="min-h-[36px] sm:min-h-[30px] inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              title={`Remove ${chip.label}`}
            >
              <span>{chip.label}</span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      ) : null}

      <Drawer
        open={isDrawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filters"
        subtitle="Narrow opportunities by type, work mode, deadline, and location"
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
        <FilterControls
          filters={filters}
          onChange={onChange}
          availableTypes={availableTypes}
          availableRegions={availableRegions}
          availableSources={availableSources}
          availableEducationLevels={availableEducationLevels}
          availableSkills={availableSkills}
        />
      </Drawer>
    </div>
  );
}
