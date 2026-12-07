"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { apiFetch } from "@/lib/api-browser";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import type { JobSourceDto } from "@/lib/services/source-service";
import type {
  AssessmentResult,
  CatalogRefreshMeta,
  CollectionReport,
  DiscoveryResult,
  IndexedOpportunitiesResponse,
  UrlAnalysisResponse,
} from "@/lib/types/ai";
import {
  DEFAULT_FILTER_STATE,
  filterAndSortOpportunities,
  filterByMySources,
  partitionOpportunities,
} from "@/lib/dashboard-filters";
import {
  analysisToDashboardItem,
  applySnapshotsToCatalogItems,
  buildDashboardQueryString,
  formatFriendlyError,
  makeOpportunityKey,
  mergeAssessmentIntoItem,
  parseFiltersFromQuery,
  recommendationToDashboardItem,
  schemaToDashboardItem,
} from "@/lib/dashboard-mappers";
import { saveLastSourceErrors } from "@/lib/source-helpers";
import { useDashboardKeyboard } from "@/lib/use-dashboard-keyboard";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineStatus } from "@/components/ui/inline-status";
import { Tabs } from "@/components/ui/tabs";
import { Toast } from "@/components/ui/toast";
import { AnalyzePanel } from "@/components/dashboard/analyze-panel";
import { CollectionSummaryBanner } from "@/components/dashboard/collection-banner";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { EmptyOnboarding } from "@/components/dashboard/empty-onboarding";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { KpiStrip } from "@/components/dashboard/kpi-strip";
import { MatchCard } from "@/components/dashboard/match-card";
import { MobileBottomBar } from "@/components/dashboard/mobile-bottom-bar";
import { OpportunityInspector } from "@/components/dashboard/opportunity-inspector";
import {
  ProgressStepper,
  type StepperPhase,
} from "@/components/dashboard/progress-stepper";
import { RestrictedTray } from "@/components/dashboard/restricted-tray";
import {
  SecondaryInsights,
  ShortcutsDialog,
} from "@/components/dashboard/secondary-insights";
import { SkeletonCards } from "@/components/dashboard/skeleton-cards";
import type {
  DashboardOpportunityItem,
  DiscoveryMode,
  UpcomingDeadlineItem,
} from "@/components/dashboard/types";

const PAGE_SIZE = 7;

export function DiscoveryWorkspace({
  profile,
  initialSavedByKey,
  sources,
  initialOverrideIds = [],
  initialItems = [],
  savedSummary = { discovered: 0, ready: 0, submitted: 0, urgentDeadlines: 0 },
  initialDeadlines = [],
  pendingCvSuggestions = 0,
  initialCatalogMeta,
}: {
  profile: CandidateProfileDto;
  initialSavedByKey: Record<string, string>;
  sources: JobSourceDto[];
  initialOverrideIds?: string[];
  initialItems?: DashboardOpportunityItem[];
  savedSummary?: {
    discovered: number;
    ready: number;
    submitted: number;
    urgentDeadlines: number;
  };
  initialDeadlines?: UpcomingDeadlineItem[];
  pendingCvSuggestions?: number;
  initialCatalogMeta?: CatalogRefreshMeta;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialParsed = useMemo(
    () => parseFiltersFromQuery(new URLSearchParams(searchParams.toString())),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [forMeItems, setForMeItems] =
    useState<DashboardOpportunityItem[]>(initialItems);
  const [catalogRawItems, setCatalogRawItems] = useState<
    DashboardOpportunityItem[] | null
  >(null);
  const [filters, setFilters] = useState(initialParsed.filters);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialParsed.selectedId ?? initialItems[0]?.id ?? null
  );
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const [savedByKey, setSavedByKey] =
    useState<Record<string, string>>(initialSavedByKey);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [assessingId, setAssessingId] = useState<string | null>(null);
  const [overrideIds, setOverrideIds] = useState<Set<string>>(
    () => new Set(initialOverrideIds)
  );
  const [overridingId, setOverridingId] = useState<string | null>(null);

  const [collecting, setCollecting] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [stepperPhase, setStepperPhase] = useState<StepperPhase>("idle");
  const [collectionReport, setCollectionReport] =
    useState<CollectionReport | null>(null);
  const [catalogMeta, setCatalogMeta] = useState<CatalogRefreshMeta>(
    initialCatalogMeta ?? {
      last_refreshed_at: null,
      refreshing: false,
      last_source_errors: [],
    }
  );

  const [analyzeDrawerOpen, setAnalyzeDrawerOpen] = useState(false);
  const [analyzeUrl, setAnalyzeUrl] = useState("");
  const [analyzeText, setAnalyzeText] = useState("");
  const [saveAndIndex, setSaveAndIndex] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] =
    useState<UrlAnalysisResponse | null>(null);

  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [errorInfo, setErrorInfo] = useState<{
    message: string;
    onRetry?: () => void;
  } | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone?: "neutral" | "error";
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const matchListRef = useRef<HTMLDivElement | null>(null);

  const mode: DiscoveryMode = filters.mode ?? "for_me";
  const activeSources = sources.filter((s) => s.enabled);
  const profileIncomplete =
    !profile.targetRole.trim() && profile.skills.length === 0;

  const currentQuery = useMemo(
    () => buildDashboardQueryString(filters, selectedId, "inspector"),
    [filters, selectedId]
  );
  useEffect(() => {
    window.history.replaceState(null, "", `/dashboard${currentQuery}`);
  }, [currentQuery]);

  useEffect(() => {
    if (!collecting && !discovering) return;
    const t0 = setTimeout(() => setStepperPhase("expanding"), 0);
    const t1 = setTimeout(() => setStepperPhase("scanning"), 1800);
    const t2 = setTimeout(() => setStepperPhase("checking"), 4500);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [collecting, discovering]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadCatalog = useCallback(async () => {
    setErrorInfo(null);
    setLoadingCatalog(true);
    try {
      const data = await apiFetch<IndexedOpportunitiesResponse>(
        "/api/opportunities",
        { method: "GET" }
      );
      if (data.catalog_meta) setCatalogMeta(data.catalog_meta);
      const mapped = data.opportunities.map(schemaToDashboardItem);
      setCatalogRawItems(mapped);
    } catch (err) {
      setErrorInfo({
        message: formatFriendlyError(err, "Could not load opportunity catalog."),
        onRetry: () => void loadCatalog(),
      });
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    if (
      (mode === "explore_all" || mode === "my_sources") &&
      catalogRawItems === null &&
      !loadingCatalog
    ) {
      void loadCatalog();
    }
  }, [mode, catalogRawItems, loadingCatalog, loadCatalog]);

  const catalogMergedItems = useMemo(() => {
    if (!catalogRawItems) return [];
    return applySnapshotsToCatalogItems(catalogRawItems, forMeItems);
  }, [catalogRawItems, forMeItems]);

  const activeBaseItems = useMemo(() => {
    if (mode === "for_me") return forMeItems;
    if (mode === "explore_all") return catalogMergedItems;
    return filterByMySources(catalogMergedItems, sources);
  }, [mode, forMeItems, catalogMergedItems, sources]);

  const partitioned = useMemo(
    () => partitionOpportunities(activeBaseItems, overrideIds),
    [activeBaseItems, overrideIds]
  );

  // In Explore All / My Sources or when explicitly filtering NOT_ELIGIBLE, include all items
  const filterSourceList = useMemo(() => {
    if (
      mode !== "for_me" ||
      filters.eligibilityStatus === "NOT_ELIGIBLE"
    ) {
      return activeBaseItems;
    }
    return partitioned.visible;
  }, [mode, filters.eligibilityStatus, activeBaseItems, partitioned.visible]);

  const filteredVisible = useMemo(
    () => filterAndSortOpportunities(filterSourceList, filters),
    [filterSourceList, filters]
  );

  const pagedVisible = useMemo(
    () => filteredVisible.slice(0, visibleLimit),
    [filteredVisible, visibleLimit]
  );

  const selectedItem = useMemo(() => {
    if (!selectedId) return pagedVisible[0] ?? filteredVisible[0] ?? null;
    return (
      activeBaseItems.find((it) => it.id === selectedId) ??
      pagedVisible[0] ??
      filteredVisible[0] ??
      null
    );
  }, [activeBaseItems, pagedVisible, filteredVisible, selectedId]);

  const availableTypes = useMemo(() => {
    const set = new Set<string>();
    for (const it of activeBaseItems) {
      if (it.opportunityType) set.add(it.opportunityType);
    }
    return Array.from(set).sort();
  }, [activeBaseItems]);

  const availableRegions = useMemo(() => {
    const set = new Set<string>();
    for (const it of activeBaseItems) {
      if (it.region) set.add(it.region);
    }
    return Array.from(set).sort();
  }, [activeBaseItems]);

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    for (const it of activeBaseItems) {
      if (it.sourceName) set.add(it.sourceName);
    }
    return Array.from(set).sort();
  }, [activeBaseItems]);

  const availableEducationLevels = useMemo(() => {
    const set = new Set<string>();
    for (const it of activeBaseItems) {
      for (const lvl of it.requiredEducationLevels ?? []) {
        if (lvl.trim()) set.add(lvl.trim());
      }
    }
    return Array.from(set).sort();
  }, [activeBaseItems]);

  const availableSkills = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of activeBaseItems) {
      for (const sk of [...it.mandatorySkills, ...it.matchedSkills]) {
        const clean = sk.trim();
        if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([sk]) => sk);
  }, [activeBaseItems]);

  const readiness = useMemo(() => {
    const checks = [
      Boolean(profile.name.trim()),
      Boolean(profile.targetRole.trim()),
      profile.skills.length >= 3,
      Boolean(profile.cvText.trim()),
      Boolean(
        (profile.githubUrl ?? "").trim() || (profile.linkedinUrl ?? "").trim()
      ),
    ];
    const done = checks.filter(Boolean).length;
    const percent = Math.round((done / checks.length) * 100);
    let hint = "Profile ready";
    if (!(profile.githubUrl ?? "").trim() && !(profile.linkedinUrl ?? "").trim()) {
      hint = "Add GitHub or LinkedIn";
    } else if (!profile.cvText.trim()) {
      hint = "Upload or paste CV";
    } else if (pendingCvSuggestions > 0) {
      hint = `${pendingCvSuggestions} CV suggestions to confirm`;
    } else if (profile.skills.length < 3) {
      hint = "Add more skills";
    }
    return { percent, hint };
  }, [profile, pendingCvSuggestions]);

  const realSkillGaps = useMemo(() => {
    const counts = new Map<string, { count: number; roles: Set<string> }>();
    for (const item of forMeItems) {
      for (const skill of item.missingSkills) {
        const clean = skill.trim();
        if (!clean) continue;
        const entry = counts.get(clean) ?? { count: 0, roles: new Set() };
        entry.count += 1;
        if (item.opportunityType) entry.roles.add(item.opportunityType);
        counts.set(clean, entry);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 3)
      .map(([skill, meta]) => ({
        skill,
        missingCount: meta.count,
        targetRoles:
          Array.from(meta.roles).slice(0, 2).join(", ") || "Matched roles",
      }));
  }, [forMeItems]);

  async function handleDiscover() {
    setErrorInfo(null);
    setDiscovering(true);
    try {
      const data = await apiFetch<{ result: DiscoveryResult }>(
        "/api/opportunities/discover",
        {
          method: "POST",
          body: JSON.stringify({ topK: 10 }),
        }
      );
      const mapped = data.result.recommendations.map(
        recommendationToDashboardItem
      );
      setForMeItems(mapped);
      setFilters((f) => ({ ...f, mode: "for_me" }));
      setVisibleLimit(PAGE_SIZE);
      setSelectedId(mapped[0]?.id ?? null);
      setStepperPhase("idle");
      setToast({
        message: `Found ${mapped.length} personalized ${mapped.length === 1 ? "match" : "matches"
          }.`,
      });
    } catch (err) {
      setStepperPhase("idle");
      setErrorInfo({
        message: formatFriendlyError(
          err,
          "Could not run matching right now."
        ),
        onRetry: () => void handleDiscover(),
      });
    } finally {
      setDiscovering(false);
    }
  }

  async function handleCollect() {
    setErrorInfo(null);
    setCollecting(true);
    try {
      const data = await apiFetch<{
        report: CollectionReport;
        catalog_meta?: CatalogRefreshMeta;
      }>("/api/opportunities/collect", {
        method: "POST",
        body: JSON.stringify({ limitPerSource: 3 }),
      });
      setCollectionReport(data.report);
      if (data.catalog_meta) setCatalogMeta(data.catalog_meta);
      saveLastSourceErrors(data.report.source_errors);
      setStepperPhase("idle");
      if (data.report.collected_opportunities.length > 0) {
        const mapped =
          data.report.collected_opportunities.map(schemaToDashboardItem);
        setCatalogRawItems((prev) => {
          if (!prev) return mapped;
          const existingIds = new Set(prev.map((p) => p.id));
          return [...mapped.filter((m) => !existingIds.has(m.id)), ...prev];
        });
      }
      setToast({
        message: `Refreshed catalog: ${data.report.fetched_count} fetched (${data.report.indexed_count} newly indexed).`,
      });
    } catch (err) {
      setStepperPhase("idle");
      setErrorInfo({
        message: formatFriendlyError(err, "Catalog refresh failed."),
        onRetry: () => void handleCollect(),
      });
    } finally {
      setCollecting(false);
    }
  }

  async function handleAssessItem(item: DashboardOpportunityItem) {
    if (!item.rawSchema) return;
    setAssessingId(item.id);
    setErrorInfo(null);
    try {
      const data = await apiFetch<{ assessment: AssessmentResult }>(
        "/api/opportunities/assess",
        {
          method: "POST",
          body: JSON.stringify({ opportunity: item.rawSchema }),
        }
      );
      const updated = mergeAssessmentIntoItem(item, data.assessment);
      setForMeItems((prev) => [
        updated,
        ...prev.filter((p) => p.id !== updated.id),
      ]);
      setCatalogRawItems((prev) =>
        prev ? prev.map((p) => (p.id === updated.id ? updated : p)) : prev
      );
      setToast({
        message: `Assessed "${item.title}": ${updated.eligibilityOutcome?.replace(/_/g, " ") ?? "Complete"}.`,
      });
    } catch (err) {
      setToast({
        tone: "error",
        message: formatFriendlyError(
          err,
          "Could not check eligibility for this posting."
        ),
      });
    } finally {
      setAssessingId(null);
    }
  }

  async function handleAnalyzeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorInfo(null);
    setAnalyzing(true);
    try {
      const data = await apiFetch<{ analysis: UrlAnalysisResponse }>(
        "/api/opportunities/analyze",
        {
          method: "POST",
          body: JSON.stringify({
            url: analyzeUrl.trim() || null,
            rawText: analyzeText.trim() || null,
            saveToIndex: saveAndIndex,
          }),
        }
      );
      setAnalysisResult(data.analysis);
      const mapped = analysisToDashboardItem(data.analysis);
      if (mapped) {
        setForMeItems((prev) => [
          mapped,
          ...prev.filter((p) => p.id !== mapped.id),
        ]);
        if (data.analysis.indexed) {
          setCatalogRawItems((prev) =>
            prev ? [mapped, ...prev.filter((p) => p.id !== mapped.id)] : prev
          );
        }
        setSelectedId(mapped.id);
      }
    } catch (err) {
      setErrorInfo({
        message: formatFriendlyError(
          err,
          "Could not analyze that link or post."
        ),
      });
    } finally {
      setAnalyzing(false);
    }
  }

  async function saveOptimistically(
    key: string,
    item: DashboardOpportunityItem
  ): Promise<string | null> {
    setSavedByKey((prev) => ({ ...prev, [key]: "__pending__" }));
    try {
      const res = await apiFetch<{ item: { id: string } }>(
        "/api/opportunities/saved",
        {
          method: "POST",
          body: JSON.stringify({
            title: item.title,
            organization: item.organization,
            opportunityType: item.opportunityType,
            deadline: item.deadline,
            sourceUrl: item.sourceUrl,
            sourceName: item.sourceName,
            opportunityId: item.opportunityId,
            externalId: item.externalId,
            lastOutcome: item.eligibilityOutcome,
            descriptionSummary: item.descriptionSummary,
            fitScore: item.hasFitAssessment ? item.fitScore : null,
            eligibilityStatus: item.eligibilityOutcome,
            rationale: item.reasoning,
            status: "Discovered",
          }),
        }
      );
      setSavedByKey((prev) => ({ ...prev, [key]: res.item.id }));
      return res.item.id;
    } catch {
      setSavedByKey((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setToast({
        tone: "error",
        message:
          "Could not save right now. Check your connection and try again.",
      });
      return null;
    }
  }

  async function deleteSavedOptimistically(
    key: string,
    savedId: string,
    item: DashboardOpportunityItem
  ) {
    setSavedByKey((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    try {
      if (savedId !== "__pending__") {
        await apiFetch(
          `/api/opportunities/saved/${encodeURIComponent(savedId)}`,
          { method: "DELETE" }
        );
      }
      setToast({
        message: `Removed "${item.title}" from pipeline.`,
        actionLabel: "Undo",
        onAction: () => void saveOptimistically(key, item),
      });
    } catch {
      setSavedByKey((prev) => ({ ...prev, [key]: savedId }));
      setToast({
        tone: "error",
        message:
          "Could not remove opportunity. Check your connection and try again.",
      });
    }
  }

  async function handleToggleSave(item: DashboardOpportunityItem) {
    const key = makeOpportunityKey(item.title, item.organization);
    const existingSavedId = savedByKey[key];
    setSavingKey(key);
    try {
      if (existingSavedId) {
        await deleteSavedOptimistically(key, existingSavedId, item);
      } else {
        const newId = await saveOptimistically(key, item);
        if (newId) {
          setToast({
            message: `Saved "${item.title}" to pipeline.`,
            actionLabel: "Undo",
            onAction: () => void deleteSavedOptimistically(key, newId, item),
          });
        }
      }
    } finally {
      setSavingKey(null);
    }
  }

  async function handlePrepareApplication(item: DashboardOpportunityItem) {
    const key = makeOpportunityKey(item.title, item.organization);
    setPreparingId(item.id);
    try {
      let targetSavedId = savedByKey[key];
      if (!targetSavedId || targetSavedId === "__pending__") {
        const savedId = await saveOptimistically(key, item);
        if (!savedId) return;
        targetSavedId = savedId;
      }
      router.push(`/pipeline?open=${encodeURIComponent(targetSavedId)}`);
    } finally {
      setPreparingId(null);
    }
  }

  async function handleShowAnyway(item: DashboardOpportunityItem) {
    setOverridingId(item.id);
    try {
      const data = await apiFetch<{ activeOpportunityIds: string[] }>(
        "/api/opportunities/overrides",
        {
          method: "POST",
          body: JSON.stringify({
            opportunityId: item.id,
            title: item.title,
            organization: item.organization,
            originalOutcome: item.eligibilityOutcome ?? "NOT_ELIGIBLE",
            action: "OVERRIDE_SHOW",
            reason: "User chose Show anyway from restricted tray.",
          }),
        }
      );
      setOverrideIds(new Set(data.activeOpportunityIds));
      setSelectedId(item.id);
      setToast({ message: `Showing "${item.title}" in your match list.` });
    } catch {
      setToast({ tone: "error", message: "Could not update hidden status." });
    } finally {
      setOverridingId(null);
    }
  }

  useDashboardKeyboard({
    items: pagedVisible,
    selectedId: selectedItem?.id ?? null,
    onSelect: (id) => setSelectedId(id),
    onToggleSave: (item) => void handleToggleSave(item),
    onOpenOriginal: (item) => {
      if (item.sourceUrl) {
        window.open(item.sourceUrl, "_blank", "noopener,noreferrer");
      }
    },
    onOpenShortcuts: () => setShortcutsOpen(true),
    searchInputRef,
  });

  const savedCount = Object.keys(savedByKey).length;
  const secondaryData = {
    upcomingDeadlines: initialDeadlines,
    topSkillGaps: realSkillGaps,
    pipelineSnapshot: {
      discovered: savedSummary.discovered || savedCount,
      ready: savedSummary.ready,
      submitted: savedSummary.submitted,
      nextActionLabel:
        savedSummary.urgentDeadlines > 0
          ? `${savedSummary.urgentDeadlines} saved deadline(s) closing within 7 days`
          : savedCount > 0
            ? "Open any saved role in Pipeline to prepare checklists & drafts."
            : "Save matches to build checklists & tailored drafts in Pipeline.",
    },
  };

  const analyzedItem = analysisResult
    ? analysisToDashboardItem(analysisResult)
    : null;
  const analyzedKey = analyzedItem
    ? makeOpportunityKey(analyzedItem.title, analyzedItem.organization)
    : null;

  const isLoadingList =
    (mode === "for_me" && discovering && forMeItems.length === 0) ||
    (mode !== "for_me" && loadingCatalog && catalogRawItems === null);

  return (
    <div className="space-y-5">
      <DashboardHeader
        profileName={profile.name}
        targetRole={profile.targetRole}
        graduationYear={profile.graduationYear}
        readinessPercent={readiness.percent}
        readinessHint={readiness.hint}
        readinessHref={`/profile?returnTo=${encodeURIComponent(`/dashboard${currentQuery}`)}`}
        lastRefreshedAt={catalogMeta.last_refreshed_at}
        activeSourcesCount={activeSources.length}
        discovering={discovering}
        collecting={collecting}
        profileIncomplete={profileIncomplete}
        onDiscover={() => void handleDiscover()}
        onCollect={() => void handleCollect()}
        onOpenAnalyze={() => setAnalyzeDrawerOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {collecting ? (
        <InlineStatus
          variant="info"
          title="Refreshing shared opportunity catalog"
          message="Fetching live postings from your enabled feeds. You can keep browsing existing opportunities."
        />
      ) : null}

      <ProgressStepper
        phase={stepperPhase}
        detail="Running eligibility and ranking against your profile."
      />

      {errorInfo ? (
        <InlineStatus
          variant="error"
          title="Could not complete request"
          message={errorInfo.message}
          actionLabel={errorInfo.onRetry ? "Try again" : undefined}
          onAction={errorInfo.onRetry}
        />
      ) : null}

      {collectionReport ? (
        <CollectionSummaryBanner
          report={collectionReport}
          onDismiss={() => setCollectionReport(null)}
        />
      ) : null}

      {/* Unified Discovery Command Dock (Modes + Summary Counters + Search & Filters) */}
      <section
        aria-label="Discovery controls"
        className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
      >
        <div className="flex flex-col gap-3 border-b border-[var(--border)] bg-[var(--surface-muted)]/35 px-3.5 py-3 sm:px-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <Tabs<DiscoveryMode>
              ariaLabel="Discovery modes"
              variant="segmented"
              activeTab={mode}
              onChange={(nextMode) => {
                setFilters((f) => ({ ...f, mode: nextMode, kpi: "ALL" }));
                setVisibleLimit(PAGE_SIZE);
              }}
              items={[
                {
                  id: "for_me",
                  label: "For Me",
                  count: forMeItems.length > 0 ? forMeItems.length : undefined,
                },
                {
                  id: "explore_all",
                  label: "Explore All",
                  count: catalogRawItems ? catalogRawItems.length : undefined,
                },
                {
                  id: "my_sources",
                  label: "My Sources",
                  count: catalogRawItems
                    ? filterByMySources(catalogMergedItems, sources).length
                    : undefined,
                },
              ]}
            />

            {mode === "my_sources" ? (
              <Link
                href="/sources"
                className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                Manage sources ({activeSources.length}) →
              </Link>
            ) : null}
          </div>

          <KpiStrip
            activeKpi={filters.kpi}
            onSelectKpi={(kpi) => {
              setFilters((f) => ({ ...f, kpi }));
              setVisibleLimit(PAGE_SIZE);
            }}
            totalVisibleCount={
              activeBaseItems.length > 0 ? filterSourceList.length : null
            }
            eligibleCount={
              activeBaseItems.length > 0 ? partitioned.eligibleCount : null
            }
            confirmCount={
              activeBaseItems.length > 0 ? partitioned.confirmCount : null
            }
            closingSoonCount={
              activeBaseItems.length > 0
                ? partitioned.closingSoonCount
                : savedSummary.urgentDeadlines
            }
            activeSourcesCount={activeSources.length}
          />
        </div>

        <FilterBar
          embedded
          filters={filters}
          onChange={(next) => {
            setFilters(next);
            setVisibleLimit(PAGE_SIZE);
          }}
          onReset={() => {
            setFilters({ ...DEFAULT_FILTER_STATE, mode });
            setVisibleLimit(PAGE_SIZE);
          }}
          availableTypes={availableTypes}
          availableRegions={availableRegions}
          availableSources={availableSources}
          availableEducationLevels={availableEducationLevels}
          availableSkills={availableSkills}
          searchInputRef={searchInputRef}
          mobileDrawerOpen={mobileFiltersOpen}
          onMobileDrawerChange={setMobileFiltersOpen}
        />
      </section>

      {/* Full-Width Opportunity Card Studio */}
      <div ref={matchListRef} className="space-y-4 min-w-0">
        {!isLoadingList && pagedVisible.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-[var(--ink-secondary)]">
            <p>
              Showing{" "}
              <span className="tabular-mono font-semibold text-[var(--ink)]">
                {pagedVisible.length}
              </span>{" "}
              of{" "}
              <span className="tabular-mono font-semibold text-[var(--ink)]">
                {filteredVisible.length}
              </span>{" "}
              {mode === "for_me"
                ? "matched opportunities"
                : mode === "my_sources"
                  ? "opportunities from your sources"
                  : "indexed opportunities"}
            </p>
            <span className="text-[11px] text-[var(--ink-muted)]">
              Click any card to inspect requirement evidence ·{" "}
              <kbd className="rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 font-mono text-[10px]">
                j
              </kbd>{" "}
              /{" "}
              <kbd className="rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 font-mono text-[10px]">
                k
              </kbd>{" "}
              to navigate
            </span>
          </div>
        ) : null}
        {isLoadingList ? (
          <SkeletonCards count={4} />
        ) : activeBaseItems.length === 0 ? (
          mode === "my_sources" ? (
            <EmptyState
              title={
                activeSources.length === 0
                  ? "No active sources enabled"
                  : "No indexed postings from your enabled sources yet"
              }
              description={
                activeSources.length === 0
                  ? "Enable built-in job boards, RSS feeds, or public Telegram channels on Job Sources."
                  : "Click Refresh opportunities above to pull recent postings from your enabled sources."
              }
              actionLabel={
                activeSources.length === 0
                  ? "Configure sources"
                  : "Refresh opportunities"
              }
              actionHref={activeSources.length === 0 ? "/sources" : undefined}
              onAction={
                activeSources.length === 0
                  ? undefined
                  : () => void handleCollect()
              }
            />
          ) : mode === "explore_all" ? (
            <EmptyState
              title="Opportunity catalog is empty"
              description="Run Refresh opportunities to collect postings from public boards and your custom feeds."
              actionLabel="Refresh opportunities"
              onAction={() => void handleCollect()}
              secondaryActionLabel="Analyze URL / post"
              onSecondaryAction={() => setAnalyzeDrawerOpen(true)}
            />
          ) : (
            <EmptyOnboarding
              profileReady={!profileIncomplete}
              activeSourcesCount={activeSources.length}
              discovering={discovering}
              collecting={collecting}
              onDiscover={() => void handleDiscover()}
              onCollect={() => void handleCollect()}
              onOpenAnalyze={() => setAnalyzeDrawerOpen(true)}
            />
          )
        ) : pagedVisible.length === 0 ? (
          <EmptyState
            title="No opportunities match your filters"
            description="Clear one or more search/filter criteria or switch discovery modes."
            actionLabel="Reset filters"
            onAction={() => setFilters({ ...DEFAULT_FILTER_STATE, mode })}
          />
        ) : (
          <>
            <div
              role="listbox"
              aria-label="Opportunities studio grid"
              className="grid gap-4 md:grid-cols-2"
            >
              {pagedVisible.map((item, idx) => {
                const key = makeOpportunityKey(item.title, item.organization);
                const isFeaturedSpotlight =
                  idx === 0 &&
                  mode === "for_me" &&
                  !filters.search.trim() &&
                  filters.kpi === "ALL" &&
                  pagedVisible.length > 1;
                return (
                  <MatchCard
                    key={item.id}
                    item={item}
                    featured={isFeaturedSpotlight}
                    selected={selectedItem?.id === item.id && mobileInspectorOpen}
                    isSaved={Boolean(savedByKey[key])}
                    isSaving={savingKey === key}
                    isPreparing={preparingId === item.id}
                    isAssessing={assessingId === item.id}
                    isOverridden={overrideIds.has(item.id)}
                    onSelect={() => {
                      setSelectedId(item.id);
                      setMobileInspectorOpen(true);
                    }}
                    onSave={() => void handleToggleSave(item)}
                    onPrepare={() => void handlePrepareApplication(item)}
                    onAssess={
                      item.rawSchema
                        ? () => void handleAssessItem(item)
                        : undefined
                    }
                    onOpenOriginal={() => {
                      if (item.sourceUrl) {
                        window.open(
                          item.sourceUrl,
                          "_blank",
                          "noopener,noreferrer"
                        );
                      }
                    }}
                  />
                );
              })}
            </div>

            {filteredVisible.length > visibleLimit ? (
              <div className="pt-1 text-center">
                <Button
                  variant="secondary"
                  className="min-h-[44px] sm:min-h-[36px]"
                  onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                >
                  Show{" "}
                  {Math.min(PAGE_SIZE, filteredVisible.length - visibleLimit)}{" "}
                  more ({filteredVisible.length - visibleLimit} remaining)
                </Button>
              </div>
            ) : null}
          </>
        )}

        {mode === "for_me" && filters.eligibilityStatus !== "NOT_ELIGIBLE" ? (
          <RestrictedTray
            items={partitioned.restricted}
            overridingId={overridingId}
            onShowAnyway={(item) => void handleShowAnyway(item)}
            onInspect={(item) => {
              setSelectedId(item.id);
              setMobileInspectorOpen(true);
            }}
          />
        ) : null}
      </div>

      <SecondaryInsights data={secondaryData} />

      <Drawer
        open={mobileInspectorOpen}
        onClose={() => setMobileInspectorOpen(false)}
        title={selectedItem?.title ?? "Opportunity details"}
        subtitle={selectedItem?.organization}
        size="lg"
      >
        <OpportunityInspector
          item={selectedItem}
          isSaved={
            selectedItem
              ? Boolean(
                savedByKey[
                makeOpportunityKey(
                  selectedItem.title,
                  selectedItem.organization
                )
                ]
              )
              : false
          }
          isSaving={
            selectedItem
              ? savingKey ===
              makeOpportunityKey(
                selectedItem.title,
                selectedItem.organization
              )
              : false
          }
          isPreparing={selectedItem ? preparingId === selectedItem.id : false}
          isAssessing={selectedItem ? assessingId === selectedItem.id : false}
          onSave={() => selectedItem && void handleToggleSave(selectedItem)}
          onPrepare={() =>
            selectedItem && void handlePrepareApplication(selectedItem)
          }
          onAssess={
            selectedItem?.rawSchema
              ? () => void handleAssessItem(selectedItem)
              : undefined
          }
          profileReturnTo={`/dashboard${currentQuery}`}
        />
      </Drawer>

      <Drawer
        open={analyzeDrawerOpen}
        onClose={() => setAnalyzeDrawerOpen(false)}
        title="Analyze a job link or post"
        subtitle="Paste any public URL or Telegram/LinkedIn posting for instant eligibility verification"
      >
        <AnalyzePanel
          analyzeUrl={analyzeUrl}
          onAnalyzeUrlChange={setAnalyzeUrl}
          analyzeText={analyzeText}
          onAnalyzeTextChange={setAnalyzeText}
          saveAndIndex={saveAndIndex}
          onSaveAndIndexChange={setSaveAndIndex}
          analyzing={analyzing}
          analysisResult={analysisResult}
          onSubmit={handleAnalyzeSubmit}
          onInspectResult={() => {
            setAnalyzeDrawerOpen(false);
            setMobileInspectorOpen(true);
          }}
          onSaveResult={() => analyzedItem && void handleToggleSave(analyzedItem)}
          isResultSaved={analyzedKey ? Boolean(savedByKey[analyzedKey]) : false}
          isResultSaving={analyzedKey !== null && savingKey === analyzedKey}
        />
      </Drawer>

      <ShortcutsDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <MobileBottomBar
        savedCount={savedCount}
        onFocusMatches={() =>
          matchListRef.current?.scrollIntoView({ behavior: "smooth" })
        }
        onOpenFilters={() => setMobileFiltersOpen(true)}
        onOpenAnalyze={() => setAnalyzeDrawerOpen(true)}
      />

      {toast ? (
        <Toast
          message={toast.message}
          tone={toast.tone}
          action={
            toast.actionLabel
              ? { label: toast.actionLabel, onClick: toast.onAction }
              : undefined
          }
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}
