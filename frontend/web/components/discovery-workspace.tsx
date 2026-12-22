"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useEventStream } from "@/hooks/use-event-stream";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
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
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineStatus } from "@/components/ui/inline-status";
import { SummaryStrip } from "@/components/ui/summary-strip";
import { Tabs } from "@/components/ui/tabs";
import { Toast } from "@/components/ui/toast";
import { AnalyzePanel } from "@/components/dashboard/analyze-panel";
import { BriefingStrip } from "@/components/dashboard/briefing-strip";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { EmptyOnboarding } from "@/components/dashboard/empty-onboarding";
import { GuidedCoachmark } from "@/components/onboarding/guided-coachmark";
import { WelcomeAnimatic } from "@/components/onboarding/welcome-animatic";
import { isSampleOpportunity, SAMPLE_OPPORTUNITIES } from "@/lib/sample-opportunities";
import {
  ONBOARDING_REPLAY_EVENT,
  updateOnboardingState,
} from "@/lib/onboarding-store";
import { FilterBar } from "@/components/dashboard/filter-bar";
import { KpiStrip } from "@/components/dashboard/kpi-strip";
import { LiveRunPanel } from "@/components/dashboard/live-run-panel";
import { MatchCard } from "@/components/dashboard/match-card";
import { OpportunityInspector } from "@/components/dashboard/opportunity-inspector";
import { RestrictedTray } from "@/components/dashboard/restricted-tray";
import { ShortcutsDialog } from "@/components/dashboard/secondary-insights";
import { SkeletonCards } from "@/components/dashboard/skeleton-cards";
import type {
  DashboardOpportunityItem,
  DiscoveryMode,
  UpcomingDeadlineItem,
} from "@/components/dashboard/types";

const PAGE_SIZE = 7;

export function DiscoveryWorkspace({
  userId = "",
  onboardingCompletedAt = null,
  profile,
  initialSavedByKey,
  sources,
  initialOverrideIds = [],
  initialDismissedIds = [],
  initialItems = [],
  savedSummary = { discovered: 0, ready: 0, submitted: 0, urgentDeadlines: 0 },
  pendingCvSuggestions = 0,
  initialCatalogMeta,
}: {
  userId?: string;
  onboardingCompletedAt?: string | null;
  profile: CandidateProfileDto;
  initialSavedByKey: Record<string, string>;
  sources: JobSourceDto[];
  initialOverrideIds?: string[];
  initialDismissedIds?: string[];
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
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [filters, setFilters] = useState(initialParsed.filters);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialParsed.selectedId ?? initialItems[0]?.id ?? null
  );
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const [savedByKey, setSavedByKey] =
    useState<Record<string, string>>(initialSavedByKey);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [pendingUnsave, setPendingUnsave] = useState<{
    key: string;
    savedId: string;
    item: DashboardOpportunityItem;
  } | null>(null);
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [assessingId, setAssessingId] = useState<string | null>(null);
  const [overrideIds, setOverrideIds] = useState<Set<string>>(
    () => new Set(initialOverrideIds)
  );
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(
    () => new Set(initialDismissedIds)
  );
  const [overridingId, setOverridingId] = useState<string | null>(null);

  const initialAutoSearch = searchParams.get("autosearch") === "1";
  const agentStream = useEventStream();
  const analyzeStream = useEventStream();
  const [liveMode, setLiveMode] = useState<"discover" | "collect">(
    () => (initialAutoSearch ? "collect" : "discover")
  );
  const [livePanelOpen, setLivePanelOpen] = useState(() => initialAutoSearch);
  const [autoSearchBooting, setAutoSearchBooting] = useState(
    () => initialAutoSearch
  );
  const livePanelRef = useRef<HTMLDivElement>(null);
  const discoverListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (livePanelOpen && agentStream.isStreaming) {
      livePanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [livePanelOpen, agentStream.isStreaming]);

  const discovering = agentStream.isStreaming && liveMode === "discover";
  const collecting = agentStream.isStreaming && liveMode === "collect";
  const analyzing = analyzeStream.isStreaming;

  const [loadingCatalog, setLoadingCatalog] = useState(false);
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
  const [analysisResult, setAnalysisResult] =
    useState<UrlAnalysisResponse | null>(null);

  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const openInspectorIfCompact = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileInspectorOpen(true);
    }
  }, []);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [sampleMode, setSampleMode] = useState(false);
  const [animaticReplayed, setAnimaticReplayed] = useState(false);
  const [localProfileReady, setLocalProfileReady] = useState(false);
  useEffect(() => {
    function onReplay() {
      setAnimaticReplayed(true);
    }
    window.addEventListener(ONBOARDING_REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(ONBOARDING_REPLAY_EVENT, onReplay);
  }, []);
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
  const autoLaunchRef = useRef(false);

  const mode: DiscoveryMode = filters.mode ?? "for_me";
  const activeSources = sources.filter((s) => s.enabled);
  const profileIncomplete =
    !profile.targetRole.trim() && profile.skills.length === 0;

  const currentQuery = useMemo(
    () => buildDashboardQueryString(filters, selectedId, "inspector"),
    [filters, selectedId]
  );
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hasLaunchParam =
      params.get("autosearch") === "1" ||
      Boolean(params.get("analyzeUrl")) ||
      Boolean(params.get("analyzeText"));
    if (hasLaunchParam && !autoLaunchRef.current) {
      return;
    }
    const nextUrl = `/dashboard${currentQuery}`;
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [currentQuery]);

  useEffect(() => {
    if (autoLaunchRef.current) return;
    const autoSearch = searchParams.get("autosearch") === "1";
    const urlParam =
      searchParams.get("analyzeUrl") ?? searchParams.get("url") ?? "";
    const textParam =
      searchParams.get("analyzeText") ?? searchParams.get("text") ?? "";
    if (!autoSearch && !urlParam && !textParam) return;

    const timer = setTimeout(() => {
      if (autoLaunchRef.current) return;
      autoLaunchRef.current = true;
      if (urlParam || textParam) {
        window.history.replaceState(null, "", `/dashboard${currentQuery}`);
        setAnalyzeUrl(urlParam);
        setAnalyzeText(textParam);
        setAnalyzeDrawerOpen(true);
        return;
      }
      if (autoSearch) {
        if (forMeItems.length === 0 || !catalogMeta.last_refreshed_at) {
          void handleCollect({ thenDiscover: true }).finally(() => {
            setAutoSearchBooting(false);
          });
        } else {
          void handleDiscover().finally(() => {
            setAutoSearchBooting(false);
          });
        }
        setTimeout(() => {
          window.history.replaceState(null, "", `/dashboard${currentQuery}`);
        }, 300);
      }
    }, 60);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(
      () => setToast(null),
      toast.actionLabel ? 12000 : 5000
    );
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
      setCatalogRawItems((prev) => {
        if (!prev || prev.length === 0) return mapped;
        const seen = new Set(mapped.map((m) => m.id));
        return [...mapped, ...prev.filter((p) => !seen.has(p.id))];
      });
      setCatalogLoaded(true);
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
      !catalogLoaded &&
      !loadingCatalog
    ) {
      void loadCatalog();
    }
  }, [mode, catalogLoaded, loadingCatalog, loadCatalog]);

  // Background-prefetch catalog and primary routes so tab/page switches feel instant
  useEffect(() => {
    router.prefetch("/pipeline");
    router.prefetch("/profile");
    if (catalogLoaded) return;
    const timer = setTimeout(() => {
      void apiFetch<IndexedOpportunitiesResponse>("/api/opportunities", {
        method: "GET",
      })
        .then((data) => {
          if (data.catalog_meta) setCatalogMeta(data.catalog_meta);
          const mapped = data.opportunities.map(schemaToDashboardItem);
          setCatalogRawItems((prev) => {
            if (!prev || prev.length === 0) return mapped;
            const seen = new Set(mapped.map((m) => m.id));
            return [...mapped, ...prev.filter((p) => !seen.has(p.id))];
          });
          setCatalogLoaded(true);
        })
        .catch(() => {
          // Silent background prefetch; explicit tab switch handles errors
        });
    }, 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const catalogMergedItems = useMemo(() => {
    if (!catalogRawItems) return [];
    return applySnapshotsToCatalogItems(catalogRawItems, forMeItems);
  }, [catalogRawItems, forMeItems]);

  const mySourcesItems = useMemo(
    () => filterByMySources(catalogMergedItems, sources),
    [catalogMergedItems, sources]
  );

  const sampleActive = sampleMode && forMeItems.length === 0 && mode === "for_me";

  const isItemDismissed = useCallback(
    (item: DashboardOpportunityItem) =>
      dismissedIds.has(item.id) ||
      (Boolean(item.opportunityId) && dismissedIds.has(item.opportunityId!)),
    [dismissedIds]
  );

  const activeBaseItems = useMemo(() => {
    if (mode === "for_me") {
      if (sampleActive) return SAMPLE_OPPORTUNITIES;
      return forMeItems.filter((it) => !isItemDismissed(it));
    }
    if (mode === "explore_all") {
      return catalogMergedItems.filter((it) => !isItemDismissed(it));
    }
    return mySourcesItems.filter((it) => !isItemDismissed(it));
  }, [
    mode,
    sampleActive,
    forMeItems,
    catalogMergedItems,
    mySourcesItems,
    isItemDismissed,
  ]);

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

  const selectedPosition = useMemo(() => {
    if (!selectedItem) return null;
    const idx = filteredVisible.findIndex((it) => it.id === selectedItem.id);
    return idx >= 0 ? { index: idx + 1, total: filteredVisible.length } : null;
  }, [selectedItem, filteredVisible]);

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

  async function handleDiscover(options?: { allowAutoCollect?: boolean }) {
    setErrorInfo(null);
    setLiveMode("discover");
    setLivePanelOpen(true);

    let streamedCount = 0;
    await agentStream.start({
      url: "/api/opportunities/discover/stream",
      body: { topK: 10 },
      onEvent: (ev) => {
        if (ev.type === "result" && ev.kind === "opportunity") {
          streamedCount += 1;
          const mapped = recommendationToDashboardItem(ev.data);
          setForMeItems((prev) => {
            const next = [mapped, ...prev.filter((p) => p.id !== mapped.id)];
            next.sort((a, b) => (b.fitScore ?? 0) - (a.fitScore ?? 0));
            return next;
          });
          setFilters((f) => (f.mode === "for_me" ? f : { ...f, mode: "for_me" }));
          setSelectedId((prev) => prev ?? mapped.id);
        }
      },
      onDone: (ev) => {
        const summary = ev.summary as
          | {
              recommendations?: DiscoveryResult["recommendations"];
              total?: number;
              summary?: string;
            }
          | undefined;
        const recs = Array.isArray(summary?.recommendations)
          ? summary.recommendations
          : null;
        const finalCount = recs
          ? recs.length
          : typeof summary?.total === "number"
            ? summary.total
            : streamedCount;
        if (
          finalCount === 0 &&
          options?.allowAutoCollect !== false &&
          typeof summary?.summary === "string" &&
          summary.summary.toLowerCase().includes("no collected or analyzed")
        ) {
          void handleCollect({ thenDiscover: false });
          return;
        }
        if (recs) {
          const mapped = recs.map(recommendationToDashboardItem);
          setForMeItems(mapped);
          setFilters((f) => (f.mode === "for_me" ? f : { ...f, mode: "for_me" }));
          setVisibleLimit(PAGE_SIZE);
          setSelectedId((prev) =>
            prev && mapped.some((m) => m.id === prev)
              ? prev
              : (mapped[0]?.id ?? null)
          );
        }
        setToast({
          message: `Found ${finalCount} personalized ${finalCount === 1 ? "match" : "matches"
            }.`,
          actionLabel: "View new matches",
          onAction: () => {
            setLivePanelOpen(false);
            matchListRef.current?.scrollIntoView({ behavior: "smooth" });
          },
        });
      },
    });
  }

  async function handleCollect(options?: { thenDiscover?: boolean }) {
    setErrorInfo(null);
    setLiveMode("collect");
    setLivePanelOpen(true);

    let streamedCount = 0;
    await agentStream.start({
      url: "/api/opportunities/collect/stream",
      body: { limitPerSource: 3 },
      onEvent: (ev) => {
        if (ev.type === "result" && ev.kind === "opportunity") {
          streamedCount += 1;
          const mapped = recommendationToDashboardItem(ev.data);
          setCatalogRawItems((prev) => {
            if (!prev) return [mapped];
            return [mapped, ...prev.filter((p) => p.id !== mapped.id)];
          });
          setForMeItems((prev) => {
            const next = [mapped, ...prev.filter((p) => p.id !== mapped.id)];
            next.sort((a, b) => (b.fitScore ?? 0) - (a.fitScore ?? 0));
            return next;
          });
          setSelectedId((prev) => prev ?? mapped.id);
        }
      },
      onDone: (ev) => {
        const summary = ev.summary as unknown as CollectionReport | undefined;
        if (summary) {
          setCatalogMeta((prev) => ({
            ...prev,
            last_refreshed_at: new Date().toISOString(),
            last_source_errors: Array.isArray(summary.source_errors)
              ? [...summary.source_errors]
              : [],
          }));
          saveLastSourceErrors(summary.source_errors ?? []);
          if (
            Array.isArray(summary.collected_opportunities) &&
            summary.collected_opportunities.length > 0
          ) {
            const mapped =
              summary.collected_opportunities.map(schemaToDashboardItem);
            setCatalogRawItems((prev) => {
              if (!prev) return mapped;
              const existingIds = new Set(prev.map((p) => p.id));
              return [...mapped.filter((m) => !existingIds.has(m.id)), ...prev];
            });
          }
        }
        if (options?.thenDiscover && !profileIncomplete && streamedCount === 0) {
          void handleDiscover();
          return;
        }
        const fetched = summary?.fetched_count ?? streamedCount;
        const indexed = summary?.indexed_count ?? streamedCount;
        setToast({
          message: `Refreshed catalog: ${fetched} fetched (${indexed} newly indexed).`,
          actionLabel: "View new matches",
          onAction: () => {
            setLivePanelOpen(false);
            matchListRef.current?.scrollIntoView({ behavior: "smooth" });
          },
        });
      },
    });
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
    await analyzeStream.start({
      url: "/api/opportunities/analyze/stream",
      body: {
        url: analyzeUrl.trim() || null,
        rawText: analyzeText.trim() || null,
        saveToIndex: saveAndIndex,
      },
      onDone: (ev) => {
        const analysis = ev.summary as unknown as UrlAnalysisResponse | undefined;
        if (!analysis) return;
        setAnalysisResult(analysis);
        const mapped = analysisToDashboardItem(analysis);
        if (mapped) {
          setForMeItems((prev) => [
            mapped,
            ...prev.filter((p) => p.id !== mapped.id),
          ]);
          if (analysis.indexed) {
            setCatalogRawItems((prev) =>
              prev ? [mapped, ...prev.filter((p) => p.id !== mapped.id)] : prev
            );
          }
          setSelectedId(mapped.id);
        }
      },
    });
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
    } catch (err) {
      setSavedByKey((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setToast({
        tone: "error",
        message:
          err instanceof BrowserApiError && err.message
            ? err.message
            : "Could not save right now. Check your connection and try again.",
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
    } catch (err) {
      setSavedByKey((prev) => ({ ...prev, [key]: savedId }));
      setToast({
        tone: "error",
        message:
          err instanceof BrowserApiError && err.message
            ? err.message
            : "Could not remove opportunity. Check your connection and try again.",
      });
    }
  }

  async function handleToggleSave(item: DashboardOpportunityItem) {
    if (isSampleOpportunity(item)) {
      setToast({
        message: "Example jobs cannot be saved. Click Find matching jobs for real postings.",
      });
      return;
    }
    const key = makeOpportunityKey(item.title, item.organization);
    const existingSavedId = savedByKey[key];
    if (existingSavedId) {
      setPendingUnsave({ key, savedId: existingSavedId, item });
      return;
    }
    setSavingKey(key);
    try {
      const newId = await saveOptimistically(key, item);
      if (newId) {
        setToast({
          message: `Saved "${item.title}" to pipeline.`,
          actionLabel: "Undo",
          onAction: () => void deleteSavedOptimistically(key, newId, item),
        });
      }
    } finally {
      setSavingKey(null);
    }
  }

  function confirmUnsave() {
    if (!pendingUnsave) return;
    const { key, savedId, item } = pendingUnsave;
    setPendingUnsave(null);
    void deleteSavedOptimistically(key, savedId, item);
  }

  async function handlePrepareApplication(item: DashboardOpportunityItem) {
    if (isSampleOpportunity(item)) {
      setToast({
        message: "Example jobs cannot be saved. Click Find matching jobs for real postings.",
      });
      return;
    }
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

  async function handleShowAnyway(
    item: DashboardOpportunityItem
  ): Promise<boolean> {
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
      return true;
    } catch {
      setToast({ tone: "error", message: "Could not update hidden status." });
      return false;
    } finally {
      setOverridingId(null);
    }
  }

  async function handleRestoreItem(item: DashboardOpportunityItem) {
    const targetOppId = item.opportunityId ?? item.id;
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.delete(item.id);
      if (item.opportunityId) next.delete(item.opportunityId);
      return next;
    });
    try {
      const data = await apiFetch<{ dismissedOpportunityIds?: string[] }>(
        "/api/opportunities/overrides",
        {
          method: "POST",
          body: JSON.stringify({
            opportunityId: targetOppId,
            title: item.title,
            organization: item.organization,
            originalOutcome: item.eligibilityOutcome ?? "DISMISSED",
            action: "RESTORE",
            reason: "User restored dismissed opportunity.",
          }),
        }
      );
      if (Array.isArray(data.dismissedOpportunityIds)) {
        setDismissedIds(new Set(data.dismissedOpportunityIds));
      }
      setToast({ message: `Restored "${item.title}".` });
    } catch {
      setDismissedIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        if (item.opportunityId) next.add(item.opportunityId);
        return next;
      });
      setToast({ tone: "error", message: "Could not restore opportunity." });
    }
  }

  async function handleDismissItem(item: DashboardOpportunityItem) {
    if (isSampleOpportunity(item)) {
      setToast({
        message: "Example jobs disappear automatically once you run Find matching jobs.",
      });
      return;
    }
    const targetOppId = item.opportunityId ?? item.id;
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      if (item.opportunityId) next.add(item.opportunityId);
      return next;
    });
    if (selectedId === item.id) {
      setSelectedId(null);
    }
    try {
      const data = await apiFetch<{ dismissedOpportunityIds?: string[] }>(
        "/api/opportunities/overrides",
        {
          method: "POST",
          body: JSON.stringify({
            opportunityId: targetOppId,
            title: item.title,
            organization: item.organization,
            originalOutcome: item.eligibilityOutcome ?? "DISMISSED",
            action: "DISMISS",
            reason: "User removed opportunity from list.",
          }),
        }
      );
      if (Array.isArray(data.dismissedOpportunityIds)) {
        setDismissedIds(new Set(data.dismissedOpportunityIds));
      }
      setToast({
        message: `Removed "${item.title}" from list.`,
        actionLabel: "Undo",
        onAction: () => void handleRestoreItem(item),
      });
    } catch {
      setDismissedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        if (item.opportunityId) next.delete(item.opportunityId);
        return next;
      });
      setToast({ tone: "error", message: "Could not remove opportunity. Try again." });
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

  const analyzedItem = analysisResult
    ? analysisToDashboardItem(analysisResult)
    : null;
  const analyzedKey = analyzedItem
    ? makeOpportunityKey(analyzedItem.title, analyzedItem.organization)
    : null;

  const isLoadingList =
    (mode === "for_me" && discovering && forMeItems.length === 0) ||
    (mode !== "for_me" && loadingCatalog && catalogRawItems === null);

  const eligibilityComputed = activeBaseItems.some(
    (item) => item.eligibilityOutcome !== null
  );

  const showThreeScreenFirstRun = Boolean(userId) && animaticReplayed;

  if (showThreeScreenFirstRun) {
    return (
      <WelcomeAnimatic
        userId={userId}
        profile={profile}
        sources={sources}
        onboardingCompletedAt={onboardingCompletedAt}
        savedCount={Object.keys(savedByKey).length}
        onDone={() => setAnimaticReplayed(false)}
        onProfileSaved={() => setLocalProfileReady(true)}
        onStartDiscover={(q) => {
          if (q) {
            setFilters((f) => ({ ...f, search: q }));
          }
          if (forMeItems.length === 0 || !catalogMeta.last_refreshed_at) {
            void handleCollect({ thenDiscover: true });
          } else {
            void handleDiscover();
          }
        }}
        onCheckJob={(payload) => {
          setAnalyzeUrl(payload.url);
          setAnalyzeText(payload.rawText);
          setAnalyzeDrawerOpen(true);
        }}
      />
    );
  }

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="relative">
        <DashboardHeader
          profileName={profile.name}
          targetRole={profile.targetRole}
          graduationYear={profile.graduationYear}
          readinessPercent={readiness.percent}
          readinessHint={readiness.hint}
          readinessHref={`/profile?returnTo=${encodeURIComponent(`/dashboard${currentQuery}`)}`}
          lastRefreshedAt={catalogMeta.last_refreshed_at}
          activeSourcesCount={activeSources.length}
          totalMatchesCount={forMeItems.length}
          discovering={discovering}
          collecting={collecting}
          profileIncomplete={profileIncomplete}
          backgroundRunLabel={
            agentStream.isStreaming && !livePanelOpen
              ? agentStream.progress
                ? `${liveMode === "discover" ? "Matching" : "Collecting"} ${agentStream.progress.done}/${agentStream.progress.total}`
                : liveMode === "discover"
                  ? "Agent matching…"
                  : "Refreshing feeds…"
              : null
          }
          onOpenBackgroundRun={() => setLivePanelOpen(true)}
          onDiscover={() => void handleDiscover()}
          onCollect={() => void handleCollect()}
          onOpenAnalyze={() => setAnalyzeDrawerOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />
        <GuidedCoachmark
          id="discover-scan"
          userId={userId}
          title="Tip · Scan for matches"
          message="Click Find matching jobs to check your active boards and see honest eligibility proof."
          onboardingCompletedAt={onboardingCompletedAt}
          savedCount={Object.keys(savedByKey).length}
          eligible={!profileIncomplete && forMeItems.length === 0 && !sampleActive}
          align="right"
        />
      </div>

      <SummaryStrip
        label="Discover summary"
        items={[
          {
            label: "Profile ready",
            value: `${readiness.percent}%`,
            tone: readiness.percent === 100 ? "matched" : "default",
          },
          {
            label: "Active sources",
            value: activeSources.length,
          },
          {
            label: "Matches found",
            value: forMeItems.length,
            tone: forMeItems.length > 0 ? "matched" : "default",
          },
          {
            label: "In pipeline",
            value: savedSummary.discovered + savedSummary.ready + savedSummary.submitted,
            tone: savedSummary.urgentDeadlines > 0 ? "closing" : "default",
            hint:
              savedSummary.urgentDeadlines > 0
                ? `${savedSummary.urgentDeadlines} closing soon`
                : undefined,
          },
        ]}
      />

      {!sampleActive && forMeItems.length > 0 ? (
        <BriefingStrip
          urgentDeadlines={savedSummary.urgentDeadlines}
          pendingCvSuggestions={pendingCvSuggestions}
        />
      ) : null}

      {sampleActive ? (
        <InlineStatus
          variant="warning"
          title="Previewing example jobs"
          message="These 3 postings are from fictional organizations so you can see how proof quotes work. They are not saved to your account."
          actionLabel="Clear examples"
          onAction={() => {
            setSampleMode(false);
            setSelectedId(null);
          }}
        />
      ) : null}

      <div ref={livePanelRef} className="scroll-mt-20">
      <LiveRunPanel
        mode={liveMode}
        status={
          livePanelOpen && agentStream.status === "idle" && autoSearchBooting
            ? "connecting"
            : agentStream.status
        }
        steps={agentStream.steps}
        sources={agentStream.sources}
        expectedSources={activeSources.map((s) => s.name)}
        progress={agentStream.progress}
        results={agentStream.results}
        error={agentStream.error}
        summaryMeta={
          agentStream.doneEvent?.summary &&
            typeof agentStream.doneEvent.summary === "object"
            ? (agentStream.doneEvent.summary as unknown as Record<
              string,
              unknown
            >)
            : null
        }
        open={livePanelOpen}
        onMinimize={() => setLivePanelOpen(false)}
        onCancel={() => agentStream.stop()}
        onRetry={() =>
          liveMode === "discover"
            ? void handleDiscover()
            : void handleCollect()
        }
        onRetrySource={
          liveMode === "collect" ? () => void handleCollect() : undefined
        }
        onSelectMatch={(match) => {
          const mapped = recommendationToDashboardItem(match);
          setFilters((f) => (f.mode === "for_me" ? f : { ...f, mode: "for_me" }));
          setSelectedId(mapped.id);
          openInspectorIfCompact();
          discoverListRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }}
        onJumpToList={() => {
          discoverListRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }}
        listTargetRef={discoverListRef}
        onDismiss={() => {
          agentStream.reset();
          setLivePanelOpen(false);
        }}
      />
      </div>

      {errorInfo ? (
        <InlineStatus
          variant="error"
          title="Could not complete request"
          message={errorInfo.message}
          actionLabel={errorInfo.onRetry ? "Try again" : undefined}
          onAction={errorInfo.onRetry}
        />
      ) : null}

      {/* Tabs + Sticky Chips & Search Bar */}
      <div ref={discoverListRef} className="scroll-mt-20 space-y-4">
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
              label: "For you",
              count: forMeItems.length > 0 ? forMeItems.length : undefined,
            },
            {
              id: "my_sources",
              label: "My sources",
              count: catalogRawItems ? mySourcesItems.length : undefined,
            },
            {
              id: "explore_all",
              label: "All jobs",
              count: catalogRawItems ? catalogRawItems.length : undefined,
            },
          ]}
        />

        {activeBaseItems.length > 0 || sampleActive || isLoadingList ? (
          <FilterBar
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
            filteredCount={isLoadingList ? null : filteredVisible.length}
            chipsRow={
              <KpiStrip
                activeKpi={filters.kpi}
                onSelectKpi={(kpi) => {
                  setFilters((f) => ({ ...f, kpi }));
                  setVisibleLimit(PAGE_SIZE);
                }}
                hasItems={activeBaseItems.length > 0}
                eligibilityComputed={eligibilityComputed}
                onCheckEligibility={() => void handleDiscover()}
                checkingEligibility={discovering}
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
                sort={filters.sort}
                onSortChange={(sort) => {
                  setFilters((f) => ({ ...f, sort }));
                  setVisibleLimit(PAGE_SIZE);
                }}
              />
            }
          />
        ) : null}
      </div>

      {/* 58 / 42 Split Workspace on Desktop; Stream + Drawer on Tablet/Mobile */}
      <div
        className={
          activeBaseItems.length > 0 || sampleActive || isLoadingList
            ? "lg:grid lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:gap-6 lg:items-start"
            : "lg:grid lg:grid-cols-1"
        }
      >
        <div ref={matchListRef} className="relative space-y-4 min-w-0">
          <GuidedCoachmark
            id="fit-proof"
            userId={userId}
            title="Tip · Inspect proof"
            message="Open any job to see the exact sentence from the posting that qualifies you."
            onboardingCompletedAt={onboardingCompletedAt}
            savedCount={Object.keys(savedByKey).length}
            eligible={forMeItems.length > 0 && !sampleActive}
            align="left"
          />
          {!isLoadingList && pagedVisible.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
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
              <span className="hidden sm:inline text-[11px] text-[var(--ink-muted)]">
                Click any card to inspect ·{" "}
                <kbd className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 font-mono text-[10px]">
                  j
                </kbd>{" "}
                /{" "}
                <kbd className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 font-mono text-[10px]">
                  k
                </kbd>{" "}
                to navigate ·{" "}
                <kbd className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 font-mono text-[10px]">
                  ?
                </kbd>{" "}
                for shortcuts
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
            ) : discovering || collecting ? (
              <SkeletonCards count={3} />
            ) : catalogMergedItems.length > 0 ? (
              <EmptyState
                title={`${catalogMergedItems.length} opportunities collected — ready to rank for your profile`}
                description={`You already have ${catalogMergedItems.length} jobs synced${mySourcesItems.length > 0 ? ` (${mySourcesItems.length} from your enabled sources)` : ""}. Score them against your CV and skills to see your top matches here, or browse them all directly.`}
                actionLabel={
                  profileIncomplete
                    ? "Complete profile to match"
                    : `Rank ${catalogMergedItems.length} jobs for me`
                }
                onAction={
                  profileIncomplete
                    ? () => router.push("/profile")
                    : () => void handleDiscover()
                }
                secondaryActionLabel={`Browse All Jobs (${catalogMergedItems.length})`}
                onSecondaryAction={() =>
                  setFilters((f) => ({
                    ...f,
                    mode: "explore_all",
                    kpi: "ALL",
                  }))
                }
              />
            ) : (
              <EmptyOnboarding
                profileReady={!profileIncomplete || localProfileReady}
                discovering={discovering}
                collecting={collecting}
                onDiscover={() => void handleDiscover()}
                onCollect={() => void handleCollect()}
                onOpenAnalyze={() => setAnalyzeDrawerOpen(true)}
                onPreviewSamples={() => {
                  setSampleMode(true);
                  setSelectedId(SAMPLE_OPPORTUNITIES[0]?.id ?? null);
                }}
              />
            )
          ) : pagedVisible.length === 0 ? (
            mode === "for_me" &&
            partitioned.restricted.length > 0 &&
            partitioned.visible.length === 0 ? (
              <EmptyState
                title={`Found ${partitioned.restricted.length} ${partitioned.restricted.length === 1 ? "role" : "roles"}, each with a requirement blocker`}
                description="Review the exact blocking reasons below, click Show anyway on any role you still want to track, or browse all synced jobs."
                actionLabel="Browse all synced jobs"
                onAction={() =>
                  setFilters((f) => ({
                    ...f,
                    mode: "explore_all",
                    kpi: "ALL",
                  }))
                }
              />
            ) : (
              <EmptyState
                title="No opportunities match your filters"
                description="Clear one or more search/filter criteria or switch discovery modes."
                actionLabel="Reset filters"
                onAction={() => setFilters({ ...DEFAULT_FILTER_STATE, mode })}
              />
            )
          ) : (
            <>
              <div
                role="listbox"
                aria-label="Opportunities studio grid"
                className="grid gap-4"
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
                      selected={selectedItem?.id === item.id}
                      isSaved={Boolean(savedByKey[key])}
                      isSaving={savingKey === key}
                      isPreparing={preparingId === item.id}
                      isAssessing={assessingId === item.id}
                      isOverridden={overrideIds.has(item.id)}
                      onSelect={() => {
                        setSelectedId(item.id);
                        if (userId && !isSampleOpportunity(item)) {
                          updateOnboardingState(userId, { inspectedFit: true });
                        }
                        openInspectorIfCompact();
                      }}
                      onSave={() => void handleToggleSave(item)}
                      onPrepare={() => void handlePrepareApplication(item)}
                      onAssess={
                        item.rawSchema
                          ? () => void handleAssessItem(item)
                          : undefined
                      }
                      onDismiss={
                        !isSampleOpportunity(item)
                          ? () => void handleDismissItem(item)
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
                <div className="pt-2 text-center">
                  <Button
                    variant="secondary"
                    className="min-h-[44px] lg:min-h-[36px] w-full sm:w-auto"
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
              defaultExpanded={pagedVisible.length === 0}
              onShowAnyway={handleShowAnyway}
              onInspect={(item) => {
                setSelectedId(item.id);
                openInspectorIfCompact();
              }}
            />
          ) : null}
        </div>

        {/* Desktop 42% Sticky Independent-Scroll Inspector */}
        {activeBaseItems.length > 0 || sampleActive || isLoadingList ? (
          <aside
            aria-label="Opportunity requirement inspector"
            className="hidden lg:block min-w-0 sticky top-[calc(56px+16px)] max-h-[calc(100dvh-56px-32px)] overflow-y-auto rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-5"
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
              onDismiss={
                selectedItem && !isSampleOpportunity(selectedItem)
                  ? () => void handleDismissItem(selectedItem)
                  : undefined
              }
              profileReturnTo={`/dashboard${currentQuery}`}
              onOpenAnalyze={() => setAnalyzeDrawerOpen(true)}
            />
          </aside>
        ) : null}
      </div>

      <Drawer
        open={mobileInspectorOpen}
        onClose={() => setMobileInspectorOpen(false)}
        title={selectedItem?.title ?? "Opportunity details"}
        subtitle={
          selectedItem
            ? `${selectedItem.organization}${
                selectedPosition
                  ? ` · ${selectedPosition.index} of ${selectedPosition.total}`
                  : ""
              }`
            : undefined
        }
        size="lg"
        footer={
          <Button
            variant="secondary"
            className="w-full min-h-[44px]"
            onClick={() => setMobileInspectorOpen(false)}
          >
            Close details
          </Button>
        }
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
          onDismiss={
            selectedItem && !isSampleOpportunity(selectedItem)
              ? () => {
                  void handleDismissItem(selectedItem);
                  setMobileInspectorOpen(false);
                }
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
          streamStatus={analyzeStream.status}
          streamSteps={analyzeStream.steps}
          streamError={analyzeStream.error}
          onCancelStream={() => analyzeStream.stop()}
          onSubmit={handleAnalyzeSubmit}
          onInspectResult={() => {
            setAnalyzeDrawerOpen(false);
            openInspectorIfCompact();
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

      <ConfirmDialog
        open={pendingUnsave !== null}
        title="Remove from pipeline?"
        description={
          pendingUnsave
            ? `"${pendingUnsave.item.title}" will be removed from your saved opportunities. You can undo this from the notification right after.`
            : ""
        }
        confirmLabel="Remove"
        cancelLabel="Keep saved"
        onConfirm={confirmUnsave}
        onCancel={() => setPendingUnsave(null)}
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
