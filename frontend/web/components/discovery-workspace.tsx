"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import type { JobSourceDto } from "@/lib/services/source-service";
import type {
  CollectionReport,
  DiscoveryResult,
  IndexedOpportunitiesResponse,
  OpportunityRecommendation,
  OpportunitySchema,
  UrlAnalysisResponse,
} from "@/lib/types/ai";
import {
  formatFitBadge,
  getCompletenessLabel,
  getOpportunityIdentifier,
  getOutcomeBadge,
} from "@/lib/eligibility-ui";
import { TraceViewer } from "@/components/trace-viewer";
import {
  OpportunityDetailDrawer,
  type OpportunityDetailData,
} from "@/components/opportunity-detail-drawer";

function makeOpportunityKey(title: string, organization: string): string {
  return `${title.trim().toLowerCase()}::${organization.trim().toLowerCase()}`;
}

type WorkspaceTab = "feed" | "analyze";

export function DiscoveryWorkspace({
  profile,
  initialSavedKeys,
  sources,
  initialOverrideIds = [],
}: {
  profile: CandidateProfileDto;
  initialSavedKeys: string[];
  sources: JobSourceDto[];
  initialOverrideIds?: string[];
}) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("feed");
  const [collecting, setCollecting] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(false);

  const [analyzeUrl, setAnalyzeUrl] = useState("");
  const [analyzeText, setAnalyzeText] = useState("");
  const [saveAnalyzedToIndex, setSaveAnalyzedToIndex] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] =
    useState<UrlAnalysisResponse | null>(null);

  const [collectionReport, setCollectionReport] =
    useState<CollectionReport | null>(null);
  const [discoveryResult, setDiscoveryResult] =
    useState<DiscoveryResult | null>(null);
  const [indexedFeed, setIndexedFeed] = useState<OpportunitySchema[] | null>(
    null
  );
  const [savedKeys, setSavedKeys] = useState<Set<string>>(
    () => new Set(initialSavedKeys)
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] =
    useState<OpportunityDetailData | null>(null);
  const [activeOverrideIds, setActiveOverrideIds] = useState<Set<string>>(
    () => new Set(initialOverrideIds)
  );
  const [overridingId, setOverridingId] = useState<string | null>(null);
  const [restrictedOpen, setRestrictedOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profileIncomplete =
    !profile.targetRole.trim() && profile.skills.length === 0;
  const activeSources = sources.filter((src) => src.enabled);

  async function handleCollect() {
    setError(null);
    setCollecting(true);
    try {
      const data = await apiFetch<{ report: CollectionReport }>(
        "/api/opportunities/collect",
        {
          method: "POST",
          body: JSON.stringify({ limitPerSource: 3 }),
        }
      );
      setCollectionReport(data.report);
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : "Live collection failed."
      );
    } finally {
      setCollecting(false);
    }
  }

  async function handleDiscover() {
    setError(null);
    setDiscovering(true);
    try {
      const data = await apiFetch<{ result: DiscoveryResult }>(
        "/api/opportunities/discover",
        {
          method: "POST",
          body: JSON.stringify({ topK: 5 }),
        }
      );
      setDiscoveryResult(data.result);
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : "AI discovery failed."
      );
    } finally {
      setDiscovering(false);
    }
  }

  async function handleLoadIndexed() {
    setError(null);
    setLoadingFeed(true);
    try {
      const data = await apiFetch<IndexedOpportunitiesResponse>(
        "/api/opportunities",
        { method: "GET" }
      );
      setIndexedFeed(data.opportunities);
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Failed to load indexed opportunities."
      );
    } finally {
      setLoadingFeed(false);
    }
  }

  async function handleAnalyzeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setAnalyzing(true);
    setAnalysisResult(null);
    try {
      const data = await apiFetch<{ analysis: UrlAnalysisResponse }>(
        "/api/opportunities/analyze",
        {
          method: "POST",
          body: JSON.stringify({
            url: analyzeUrl.trim() || null,
            rawText: analyzeText.trim() || null,
            saveToIndex: saveAnalyzedToIndex,
          }),
        }
      );
      setAnalysisResult(data.analysis);
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.rule
            ? `${err.message} (${err.rule})`
            : err.message
          : "Could not analyze URL or posting text."
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSaveOpportunity(payload: {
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
  }) {
    const key = makeOpportunityKey(payload.title, payload.organization);
    setSavingKey(key);
    setError(null);
    try {
      await apiFetch("/api/opportunities/saved", {
        method: "POST",
        body: JSON.stringify({
          ...payload,
          status: "Discovered",
        }),
      });
      setSavedKeys((prev) => new Set(prev).add(key));
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Could not save opportunity."
      );
    } finally {
      setSavingKey(null);
    }
  }

  async function handleToggleOverride(
    rec: OpportunityRecommendation,
    action: "OVERRIDE_SHOW" | "REVOKE_OVERRIDE"
  ) {
    const oppId = getOpportunityIdentifier(
      rec.opportunity_id,
      rec.title,
      rec.organization
    );
    setOverridingId(oppId);
    setError(null);
    try {
      const data = await apiFetch<{ activeOpportunityIds: string[] }>(
        "/api/opportunities/overrides",
        {
          method: "POST",
          body: JSON.stringify({
            opportunityId: oppId,
            title: rec.title,
            organization: rec.organization,
            originalOutcome: rec.eligibility?.outcome ?? "NOT_ELIGIBLE",
            action,
            reason:
              action === "OVERRIDE_SHOW"
                ? "User manually chose Show anyway from Restricted tray."
                : "User hid restricted opportunity again.",
          }),
        }
      );
      setActiveOverrideIds(new Set(data.activeOpportunityIds));
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Failed to update restriction override."
      );
    } finally {
      setOverridingId(null);
    }
  }

  const drawerKey = selectedDetail
    ? makeOpportunityKey(selectedDetail.title, selectedDetail.organization)
    : null;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Opportunity Discovery &amp; Analyzer
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Target Role:{" "}
              <span className="font-medium text-slate-900">
                {profile.targetRole || "Not set"}
              </span>{" "}
              | Class of{" "}
              <span className="font-medium text-slate-900">
                {profile.graduationYear}
              </span>{" "}
              | {profile.skills.length} skills
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/sources"
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Sources ({activeSources.length} active)
            </Link>
            <Link
              href="/profile"
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Edit Profile
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-500 mr-1">
            Active sources:
          </span>
          {activeSources.length === 0 ? (
            <Link
              href="/sources"
              className="text-xs font-medium text-amber-700 underline"
            >
              None enabled - configure sources
            </Link>
          ) : (
            activeSources.map((src) => (
              <span
                key={src.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {src.name}
              </span>
            ))
          )}
        </div>

        {profileIncomplete ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Your profile has no target role or skills yet.{" "}
            <Link href="/profile" className="font-semibold underline">
              Complete your profile
            </Link>{" "}
            before running live collection or AI discovery.
          </div>
        ) : null}

        <div className="border-b border-slate-200 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab("feed");
              setError(null);
            }}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition ${
              activeTab === "feed"
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Live Feed &amp; AI Match
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("analyze");
              setError(null);
            }}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition ${
              activeTab === "analyze"
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Analyze URL or Post (LinkedIn / Telegram)
          </button>
        </div>

        {activeTab === "feed" ? (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleCollect}
              disabled={collecting || profileIncomplete || activeSources.length === 0}
              className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {collecting
                ? "Collecting live jobs..."
                : "Collect Live Jobs for My Profile"}
            </button>

            <button
              type="button"
              onClick={handleDiscover}
              disabled={discovering || profileIncomplete}
              className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {discovering ? "Evaluating matches..." : "Discover & Assess Matches"}
            </button>

            <button
              type="button"
              onClick={handleLoadIndexed}
              disabled={loadingFeed}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {loadingFeed ? "Loading index..." : "Browse Vector Index"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleAnalyzeSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="analyze-url"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Job Webpage or Public Telegram Link (Optional)
              </label>
              <input
                id="analyze-url"
                type="url"
                value={analyzeUrl}
                onChange={(e) => setAnalyzeUrl(e.target.value)}
                placeholder="https://careers.example.com/intern or https://t.me/s/channel/123"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="analyze-text"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Or Paste Job Text (Best for LinkedIn / Telegram Afriwork Posts)
              </label>
              <textarea
                id="analyze-text"
                rows={4}
                value={analyzeText}
                onChange={(e) => setAnalyzeText(e.target.value)}
                placeholder="Paste the job announcement text from LinkedIn, Afriwork Telegram, or any portal..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={saveAnalyzedToIndex}
                  onChange={(e) => setSaveAnalyzedToIndex(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Add extracted posting to searchable vector index
              </label>

              <button
                type="submit"
                disabled={analyzing || (!analyzeUrl.trim() && !analyzeText.trim())}
                className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {analyzing ? "Analyzing posting..." : "Analyze & Check Eligibility"}
              </button>
            </div>
          </form>
        )}

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        ) : null}
      </section>

      {analysisResult ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          {!analysisResult.is_opportunity || !analysisResult.opportunity ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-semibold">No job posting detected</p>
              <p className="mt-1">{analysisResult.reason}</p>
            </div>
          ) : (
            (() => {
              const opp = analysisResult.opportunity;
              const assess = analysisResult.assessment;
              const key = makeOpportunityKey(opp.title, opp.organization);
              const isSaved = savedKeys.has(key);

              return (
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                          Source: {analysisResult.source_name}
                        </span>
                        {analysisResult.indexed ? (
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                            Indexed in Vector Store
                          </span>
                        ) : null}
                      </div>
                      <h2 className="text-lg font-semibold text-slate-900">
                        {opp.title}
                      </h2>
                      <p className="text-sm text-slate-600">
                        {opp.organization} | {opp.location}
                      </p>
                    </div>

                    {assess ? (
                      <div className="flex flex-wrap gap-2">
                        {(() => {
                          const badge = getOutcomeBadge(
                            assess.eligibility?.outcome,
                            assess.is_eligible
                          );
                          const completenessBadge = getCompletenessLabel(
                            assess.eligibility?.assessment_completeness
                          );
                          return (
                            <>
                              <span
                                className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                              {assess.fit ? (
                                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                                  {formatFitBadge(assess.fit, null)}
                                </span>
                              ) : null}
                              {completenessBadge ? (
                                <span
                                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${completenessBadge.className}`}
                                >
                                  {completenessBadge.label}
                                </span>
                              ) : null}
                            </>
                          );
                        })()}
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                          {opp.deadline
                            ? `${opp.deadline} (${assess.deadline_status})`
                            : `Deadline: ${assess.deadline_status}`}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {assess ? (
                    <p className="text-sm text-slate-700">{assess.verdict_summary}</p>
                  ) : (
                    <p className="text-sm text-slate-700">{analysisResult.reason}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDetail({
                          opportunityId: assess?.opportunity_id ?? opp.opportunity_id,
                          title: opp.title,
                          organization: opp.organization,
                          opportunityType: opp.opportunity_type,
                          location: opp.location,
                          isRemote: opp.is_remote,
                          deadline: opp.deadline,
                          deadlineStatus: assess?.deadline_status,
                          daysRemaining: assess?.days_remaining,
                          sourceUrl: opp.source_url,
                          sourceName: opp.source_name ?? analysisResult.source_name,
                          descriptionSummary: opp.description_summary,
                          mandatorySkills: opp.mandatory_skills,
                          preferredSkills: opp.preferred_skills,
                          matchedSkills: assess?.matched_skills,
                          missingSkills: assess?.missing_skills,
                          targetGraduationYears: opp.target_graduation_years,
                          fitScore: assess?.fit?.score ?? null,
                          eligibilityStatus: assess
                            ? getOutcomeBadge(
                                assess.eligibility?.outcome,
                                assess.is_eligible
                              ).label
                            : null,
                          reasoning: assess?.verdict_summary,
                          eligibility: assess?.eligibility ?? null,
                          fit: assess?.fit ?? null,
                        })
                      }
                      className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      View Full Details
                    </button>

                    <button
                      type="button"
                      disabled={isSaved || savingKey === key}
                      onClick={() =>
                        handleSaveOpportunity({
                          title: opp.title,
                          organization: opp.organization,
                          opportunityType: opp.opportunity_type,
                          deadline: opp.deadline,
                          sourceUrl: opp.source_url,
                          sourceName: opp.source_name ?? analysisResult.source_name,
                          opportunityId: assess?.opportunity_id ?? opp.opportunity_id,
                          externalId: assess?.external_id ?? opp.external_id,
                          lastOutcome: assess?.eligibility?.outcome ?? null,
                          descriptionSummary: opp.description_summary,
                          fitScore: assess?.fit?.score ?? null,
                          eligibilityStatus: assess
                            ? getOutcomeBadge(
                                assess.eligibility?.outcome,
                                assess.is_eligible
                              ).label
                            : null,
                          rationale: assess?.verdict_summary ?? analysisResult.reason,
                        })
                      }
                      className={`rounded-lg px-4 py-2 text-xs font-medium transition ${
                        isSaved
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                      }`}
                    >
                      {isSaved
                        ? "Saved in Pipeline"
                        : savingKey === key
                          ? "Saving..."
                          : "Save to Pipeline"}
                    </button>
                  </div>

                  {assess ? (
                    <TraceViewer
                      trace={assess.trace}
                      title="Eligibility Verification Trace"
                    />
                  ) : null}
                </div>
              );
            })()
          )}
        </section>
      ) : null}

      {collectionReport ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Live Collection Report
            </h2>
            <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
              {collectionReport.indexed_count} newly indexed
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-lg font-bold text-slate-900">
                {collectionReport.fetched_count}
              </p>
              <p className="text-xs text-slate-600">Fetched</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-lg font-bold text-slate-900">
                {collectionReport.extracted_count}
              </p>
              <p className="text-xs text-slate-600">Extracted</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-lg font-bold text-emerald-700">
                {collectionReport.indexed_count}
              </p>
              <p className="text-xs text-slate-600">Indexed</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-lg font-bold text-slate-700">
                {collectionReport.skipped_existing}
              </p>
              <p className="text-xs text-slate-600">Duplicates Skipped</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-lg font-bold text-rose-700">
                {collectionReport.blocked_count + collectionReport.failed_count}
              </p>
              <p className="text-xs text-slate-600">Blocked / Failed</p>
            </div>
          </div>

          {collectionReport.search_keywords_used.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 mr-1">
                Search terms:
              </span>
              {collectionReport.search_keywords_used.map((kw) => (
                <span
                  key={kw}
                  className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700"
                >
                  {kw}
                </span>
              ))}
            </div>
          ) : null}

          {collectionReport.collected_opportunities.length > 0 ? (
            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
              {collectionReport.collected_opportunities.map((opp) => {
                const key = makeOpportunityKey(opp.title, opp.organization);
                const isSaved = savedKeys.has(key);

                return (
                  <div
                    key={`${opp.title}-${opp.organization}`}
                    className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {opp.title}
                        </span>
                        {opp.source_name ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                            {opp.source_name}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-600">
                        {opp.organization} | {opp.location}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDetail({
                            opportunityId: opp.opportunity_id,
                            title: opp.title,
                            organization: opp.organization,
                            opportunityType: opp.opportunity_type,
                            location: opp.location,
                            isRemote: opp.is_remote,
                            deadline: opp.deadline,
                            sourceUrl: opp.source_url,
                            sourceName: opp.source_name,
                            descriptionSummary: opp.description_summary,
                            mandatorySkills: opp.mandatory_skills,
                            preferredSkills: opp.preferred_skills,
                            targetGraduationYears: opp.target_graduation_years,
                          })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        View Details
                      </button>
                      <button
                        type="button"
                        disabled={isSaved || savingKey === key}
                        onClick={() =>
                          handleSaveOpportunity({
                            title: opp.title,
                            organization: opp.organization,
                            opportunityType: opp.opportunity_type,
                            deadline: opp.deadline,
                            sourceUrl: opp.source_url,
                            sourceName: opp.source_name,
                            opportunityId: opp.opportunity_id,
                            externalId: opp.external_id,
                            descriptionSummary: opp.description_summary,
                          })
                        }
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                          isSaved
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-indigo-600 text-white hover:bg-indigo-700"
                        }`}
                      >
                        {isSaved ? "Saved" : "Save"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {collectionReport.source_errors.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Source warnings: {collectionReport.source_errors.join(" | ")}
            </div>
          ) : null}
        </section>
      ) : null}

      {discoveryResult ? (() => {
        const visibleRecs = discoveryResult.recommendations.filter((rec) => {
          const outcome =
            rec.eligibility?.outcome ??
            (rec.is_eligible ? "ELIGIBLE" : "NOT_ELIGIBLE");
          if (outcome !== "NOT_ELIGIBLE") {
            return true;
          }
          const oppId = getOpportunityIdentifier(
            rec.opportunity_id,
            rec.title,
            rec.organization
          );
          return activeOverrideIds.has(oppId);
        });

        const restrictedRecs = discoveryResult.recommendations.filter((rec) => {
          const outcome =
            rec.eligibility?.outcome ??
            (rec.is_eligible ? "ELIGIBLE" : "NOT_ELIGIBLE");
          if (outcome !== "NOT_ELIGIBLE") {
            return false;
          }
          const oppId = getOpportunityIdentifier(
            rec.opportunity_id,
            rec.title,
            rec.organization
          );
          return !activeOverrideIds.has(oppId);
        });

        return (
          <section className="space-y-4">
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-indigo-800">
                AI Advisory Summary
              </h2>
              <p className="mt-1.5 text-sm text-indigo-950">
                {discoveryResult.summary}
              </p>
            </div>

            <div className="grid gap-4">
              {visibleRecs.map((rec) => {
                const key = makeOpportunityKey(rec.title, rec.organization);
                const isSaved = savedKeys.has(key);
                const oppId = getOpportunityIdentifier(
                  rec.opportunity_id,
                  rec.title,
                  rec.organization
                );
                const badge = getOutcomeBadge(
                  rec.eligibility?.outcome,
                  rec.is_eligible
                );
                const completenessBadge = getCompletenessLabel(
                  rec.eligibility?.assessment_completeness
                );
                const isOverridden =
                  (rec.eligibility?.outcome === "NOT_ELIGIBLE" ||
                    (!rec.eligibility && !rec.is_eligible)) &&
                  activeOverrideIds.has(oppId);

                return (
                  <article
                    key={oppId}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {rec.source_name ? (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                              Source: {rec.source_name}
                            </span>
                          ) : null}
                          {rec.location ? (
                            <span className="text-xs text-slate-500">
                              {rec.is_remote ? "Remote" : rec.location}
                            </span>
                          ) : null}
                          {isOverridden ? (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                              Manual Override Shown (Originally Not Eligible)
                            </span>
                          ) : null}
                        </div>
                        <h3 className="text-lg font-semibold text-slate-900">
                          {rec.title}
                        </h3>
                        <p className="text-sm text-slate-600">{rec.organization}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                          {formatFitBadge(rec.fit, rec.relevance_score)}
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {completenessBadge ? (
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${completenessBadge.className}`}
                          >
                            {completenessBadge.label}
                          </span>
                        ) : null}
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            rec.deadline_status === "EXPIRED"
                              ? "bg-rose-100 text-rose-800"
                              : rec.deadline_status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {rec.deadline
                            ? `${rec.deadline} (${rec.deadline_status})`
                            : `Deadline: ${rec.deadline_status}`}
                        </span>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-700">
                      {rec.reasoning}
                    </p>

                    {rec.eligibility &&
                    rec.eligibility.confirmation_prompts.length > 0 ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 space-y-1">
                        <p className="font-semibold">Needs Confirmation</p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {rec.eligibility.confirmation_prompts
                            .slice(0, 3)
                            .map((prompt, idx) => (
                              <li key={idx}>{prompt}</li>
                            ))}
                        </ul>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap gap-4 text-xs">
                      {rec.matched_skills.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-emerald-700">
                            Matched:
                          </span>
                          {rec.matched_skills.map((skill) => (
                            <span
                              key={skill}
                              className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-800"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {rec.missing_skills.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-amber-700">
                            Missing Required:
                          </span>
                          {rec.missing_skills.map((skill) => (
                            <span
                              key={skill}
                              className="rounded bg-amber-50 px-2 py-0.5 text-amber-800"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedDetail({
                              opportunityId: rec.opportunity_id,
                              title: rec.title,
                              organization: rec.organization,
                              opportunityType: rec.opportunity_type,
                              location: rec.location,
                              isRemote: rec.is_remote,
                              deadline: rec.deadline,
                              deadlineStatus: rec.deadline_status,
                              daysRemaining: rec.days_remaining,
                              sourceUrl: rec.source_url,
                              sourceName: rec.source_name,
                              descriptionSummary: rec.description_summary,
                              mandatorySkills: rec.mandatory_skills,
                              preferredSkills: rec.preferred_skills,
                              matchedSkills: rec.matched_skills,
                              missingSkills: rec.missing_skills,
                              targetGraduationYears: rec.target_graduation_years,
                              fitScore: rec.fit?.score ?? rec.relevance_score,
                              eligibilityStatus: badge.label,
                              reasoning: rec.reasoning,
                              eligibility: rec.eligibility ?? null,
                              fit: rec.fit ?? null,
                            })
                          }
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          View Full Details
                        </button>

                        {isOverridden ? (
                          <button
                            type="button"
                            disabled={overridingId === oppId}
                            onClick={() =>
                              void handleToggleOverride(rec, "REVOKE_OVERRIDE")
                            }
                            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
                          >
                            {overridingId === oppId
                              ? "Updating..."
                              : "Hide Restriction"}
                          </button>
                        ) : null}

                        {rec.source_url ? (
                          <a
                            href={rec.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-medium text-indigo-600 hover:underline"
                          >
                            Open Original Post
                          </a>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        disabled={isSaved || savingKey === key}
                        onClick={() =>
                          handleSaveOpportunity({
                            title: rec.title,
                            organization: rec.organization,
                            opportunityType: rec.opportunity_type,
                            deadline: rec.deadline,
                            sourceUrl: rec.source_url,
                            sourceName: rec.source_name,
                            opportunityId: rec.opportunity_id,
                            externalId: rec.external_id,
                            lastOutcome: rec.eligibility?.outcome ?? null,
                            descriptionSummary: rec.description_summary,
                            fitScore: rec.fit?.score ?? rec.relevance_score,
                            eligibilityStatus: badge.label,
                            rationale: rec.reasoning,
                          })
                        }
                        className={`rounded-lg px-4 py-2 text-xs font-medium transition ${
                          isSaved
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                        }`}
                      >
                        {isSaved
                          ? "Saved in Pipeline"
                          : savingKey === key
                            ? "Saving..."
                            : "Save to Pipeline"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {restrictedRecs.length > 0 ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-rose-900">
                      Restricted Opportunities ({restrictedRecs.length})
                    </h3>
                    <p className="text-xs text-rose-800">
                      Filtered due to confirmed Tier-1 or mandatory failures. Original eligibility is preserved even if you choose Show anyway.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRestrictedOpen((prev) => !prev)}
                    className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-50"
                  >
                    {restrictedOpen
                      ? "Collapse Restricted"
                      : `Show Restricted (${restrictedRecs.length})`}
                  </button>
                </div>

                {restrictedOpen ? (
                  <div className="space-y-3 pt-2 border-t border-rose-200">
                    {restrictedRecs.map((rec) => {
                      const oppId = getOpportunityIdentifier(
                        rec.opportunity_id,
                        rec.title,
                        rec.organization
                      );
                      const blockerChecks = [
                        ...(rec.eligibility?.tier1_checks ?? []),
                        ...(rec.eligibility?.tier2_checks ?? []),
                      ].filter((c) => c.status === "MISSING");
                      const uncertainCount = [
                        ...(rec.eligibility?.tier1_checks ?? []),
                        ...(rec.eligibility?.tier2_checks ?? []),
                      ].filter(
                        (c) =>
                          c.status === "NEEDS_CONFIRMATION" ||
                          c.status === "UNVERIFIED"
                      ).length;

                      return (
                        <div
                          key={`restricted-${oppId}`}
                          className="rounded-xl border border-rose-200 bg-white p-4 space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-semibold text-slate-900">
                                {rec.title}
                              </h4>
                              <p className="text-slate-600">{rec.organization}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-medium text-indigo-700">
                                {formatFitBadge(rec.fit, rec.relevance_score)}
                              </span>
                              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-800">
                                Not Eligible
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <p className="font-semibold text-rose-900">
                              Confirmed Restriction
                              {blockerChecks.length > 1 ? "s" : ""}:
                            </p>
                            {blockerChecks.length > 0 ? (
                              blockerChecks.map((chk, idx) => (
                                <div
                                  key={`${chk.requirement_id}-${idx}`}
                                  className="rounded-lg bg-rose-50 px-3 py-2 text-rose-900 space-y-1"
                                >
                                  <p>{chk.reason}</p>
                                  {chk.supporting_quote ? (
                                    <blockquote className="border-l-2 border-rose-300 pl-2 italic text-[11px] text-rose-800">
                                      &ldquo;{chk.supporting_quote}&rdquo;
                                    </blockquote>
                                  ) : null}
                                </div>
                              ))
                            ) : (
                              <p className="text-rose-800">{rec.reasoning}</p>
                            )}
                            {uncertainCount > 0 ? (
                              <p className="text-[11px] text-amber-800">
                                Also has {uncertainCount} uncertain/unverified requirement(s) alongside the confirmed restriction above.
                              </p>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedDetail({
                                  opportunityId: rec.opportunity_id,
                                  title: rec.title,
                                  organization: rec.organization,
                                  opportunityType: rec.opportunity_type,
                                  location: rec.location,
                                  isRemote: rec.is_remote,
                                  deadline: rec.deadline,
                                  deadlineStatus: rec.deadline_status,
                                  daysRemaining: rec.days_remaining,
                                  sourceUrl: rec.source_url,
                                  sourceName: rec.source_name,
                                  descriptionSummary: rec.description_summary,
                                  mandatorySkills: rec.mandatory_skills,
                                  preferredSkills: rec.preferred_skills,
                                  matchedSkills: rec.matched_skills,
                                  missingSkills: rec.missing_skills,
                                  targetGraduationYears: rec.target_graduation_years,
                                  fitScore: rec.fit?.score ?? rec.relevance_score,
                                  eligibilityStatus: "Not Eligible",
                                  reasoning: rec.reasoning,
                                  eligibility: rec.eligibility ?? null,
                                  fit: rec.fit ?? null,
                                })
                              }
                              className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                            >
                              View Evidence
                            </button>
                            <button
                              type="button"
                              disabled={overridingId === oppId}
                              onClick={() =>
                                void handleToggleOverride(rec, "OVERRIDE_SHOW")
                              }
                              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-100"
                            >
                              {overridingId === oppId ? "Saving..." : "Show anyway"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}

            <TraceViewer
              trace={discoveryResult.trace}
              title="Discovery Agent Execution Trace"
            />
          </section>
        );
      })() : null}

      {indexedFeed ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Indexed Opportunities ({indexedFeed.length})
          </h2>

          {indexedFeed.length === 0 ? (
            <p className="text-sm text-slate-600">
              Vector store is currently empty. Click Collect Live Jobs above to populate it.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {indexedFeed.map((opp) => {
                const key = makeOpportunityKey(opp.title, opp.organization);
                const isSaved = savedKeys.has(key);

                return (
                  <div
                    key={`${opp.opportunity_id ?? `${opp.title}-${opp.organization}`}`}
                    className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {opp.title}
                        </h3>
                        {opp.source_name ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                            {opp.source_name}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-600">
                        {opp.organization} | {opp.opportunity_type} | {opp.location}
                        {opp.deadline ? ` | Deadline: ${opp.deadline}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDetail({
                            opportunityId: opp.opportunity_id,
                            title: opp.title,
                            organization: opp.organization,
                            opportunityType: opp.opportunity_type,
                            location: opp.location,
                            isRemote: opp.is_remote,
                            deadline: opp.deadline,
                            sourceUrl: opp.source_url,
                            sourceName: opp.source_name,
                            descriptionSummary: opp.description_summary,
                            mandatorySkills: opp.mandatory_skills,
                            preferredSkills: opp.preferred_skills,
                            targetGraduationYears: opp.target_graduation_years,
                          })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        View Details
                      </button>

                      <button
                        type="button"
                        disabled={isSaved || savingKey === key}
                        onClick={() =>
                          handleSaveOpportunity({
                            title: opp.title,
                            organization: opp.organization,
                            opportunityType: opp.opportunity_type,
                            deadline: opp.deadline,
                            sourceUrl: opp.source_url,
                            sourceName: opp.source_name,
                            opportunityId: opp.opportunity_id,
                            externalId: opp.external_id,
                            descriptionSummary: opp.description_summary,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                          isSaved
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-indigo-600 text-white hover:bg-indigo-700"
                        }`}
                      >
                        {isSaved
                          ? "Saved"
                          : savingKey === key
                            ? "Saving..."
                            : "Save"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      <OpportunityDetailDrawer
        item={selectedDetail}
        onClose={() => setSelectedDetail(null)}
        isSaved={drawerKey ? savedKeys.has(drawerKey) : false}
        saving={drawerKey !== null && savingKey === drawerKey}
        onSave={
          selectedDetail
            ? () =>
                handleSaveOpportunity({
                  title: selectedDetail.title,
                  organization: selectedDetail.organization,
                  opportunityType: selectedDetail.opportunityType,
                  deadline: selectedDetail.deadline,
                  sourceUrl: selectedDetail.sourceUrl,
                  sourceName: selectedDetail.sourceName,
                  opportunityId: selectedDetail.opportunityId,
                  descriptionSummary: selectedDetail.descriptionSummary,
                  fitScore: selectedDetail.fitScore,
                  eligibilityStatus: selectedDetail.eligibilityStatus,
                  rationale: selectedDetail.reasoning,
                })
            : undefined
        }
      />
    </div>
  );
}
