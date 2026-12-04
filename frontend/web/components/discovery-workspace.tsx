"use client";

import Link from "next/link";
import { useState } from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import type {
  CollectionReport,
  DiscoveryResult,
  IndexedOpportunitiesResponse,
  OpportunitySchema,
} from "@/lib/types/ai";
import { TraceViewer } from "@/components/trace-viewer";

function makeOpportunityKey(title: string, organization: string): string {
  return `${title.trim().toLowerCase()}::${organization.trim().toLowerCase()}`;
}

export function DiscoveryWorkspace({
  profile,
  initialSavedKeys,
}: {
  profile: CandidateProfileDto;
  initialSavedKeys: string[];
}) {
  const [rssInput, setRssInput] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(false);

  const [collectionReport, setCollectionReport] = useState<CollectionReport | null>(
    null
  );
  const [discoveryResult, setDiscoveryResult] = useState<DiscoveryResult | null>(null);
  const [indexedFeed, setIndexedFeed] = useState<OpportunitySchema[] | null>(null);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(
    () => new Set(initialSavedKeys)
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const profileIncomplete =
    !profile.targetRole.trim() && profile.skills.length === 0;

  async function handleCollect() {
    setError(null);
    setCollecting(true);
    try {
      const rssFeeds = rssInput
        .split(",")
        .map((url) => url.trim())
        .filter(Boolean);

      const data = await apiFetch<{ report: CollectionReport }>(
        "/api/opportunities/collect",
        {
          method: "POST",
          body: JSON.stringify({ limitPerSource: 3, rssFeeds }),
        }
      );
      setCollectionReport(data.report);
    } catch (err) {
      setError(
        err instanceof BrowserApiError
          ? err.message
          : "Live collection failed."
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
        err instanceof BrowserApiError
          ? err.message
          : "AI discovery failed."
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

  async function handleSaveOpportunity(payload: {
    title: string;
    organization: string;
    opportunityType?: string;
    deadline?: string | null;
    sourceUrl?: string | null;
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

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Opportunity Discovery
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
          <Link
            href="/profile"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Edit Profile
          </Link>
        </div>

        {profileIncomplete ? (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Your profile has no target role or skills yet.{" "}
            <Link href="/profile" className="font-semibold underline">
              Complete your profile
            </Link>{" "}
            before running live collection or AI discovery.
          </div>
        ) : null}

        <div className="mt-5 space-y-3">
          <div>
            <label
              htmlFor="rss-feeds"
              className="block text-xs font-medium uppercase tracking-wide text-slate-500"
            >
              Optional Custom RSS Feeds (comma-separated)
            </label>
            <input
              id="rss-feeds"
              type="text"
              value={rssInput}
              onChange={(e) => setRssInput(e.target.value)}
              placeholder="https://example.com/jobs.rss"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleCollect}
              disabled={collecting || profileIncomplete}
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
        </div>

        {error ? (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        ) : null}
      </section>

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

          {collectionReport.source_errors.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Source warnings: {collectionReport.source_errors.join(" | ")}
            </div>
          ) : null}
        </section>
      ) : null}

      {discoveryResult ? (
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
            {discoveryResult.recommendations.map((rec) => {
              const key = makeOpportunityKey(rec.title, rec.organization);
              const isSaved = savedKeys.has(key);
              const scorePct = Math.round(rec.relevance_score * 100);

              return (
                <article
                  key={`${rec.title}-${rec.organization}`}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">
                        {rec.title}
                      </h3>
                      <p className="text-sm text-slate-600">{rec.organization}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                        {scorePct}% match
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          rec.is_eligible
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {rec.is_eligible ? "Eligible" : "Not Eligible"}
                      </span>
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

                  <div className="flex flex-wrap gap-4 text-xs">
                    {rec.matched_skills.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-emerald-700">Matched:</span>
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
                        <span className="font-medium text-amber-700">Missing:</span>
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

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <Link
                      href="/pipeline"
                      className="text-xs font-medium text-slate-500 hover:text-slate-900"
                    >
                      View Pipeline
                    </Link>
                    <button
                      type="button"
                      disabled={isSaved || savingKey === key}
                      onClick={() =>
                        handleSaveOpportunity({
                          title: rec.title,
                          organization: rec.organization,
                          deadline: rec.deadline,
                          fitScore: rec.relevance_score,
                          eligibilityStatus: rec.is_eligible
                            ? "Eligible"
                            : "Not Eligible",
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

          <TraceViewer
            trace={discoveryResult.trace}
            title="Discovery Agent Execution Trace"
          />
        </section>
      ) : null}

      {indexedFeed ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Indexed Opportunities ({indexedFeed.length})
            </h2>
          </div>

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
                    key={`${opp.title}-${opp.organization}`}
                    className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {opp.title}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {opp.organization} | {opp.opportunity_type} | {opp.location}
                        {opp.deadline ? ` | Deadline: ${opp.deadline}` : ""}
                      </p>
                      {opp.source_url ? (
                        <a
                          href={opp.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-block text-xs text-indigo-600 hover:underline"
                        >
                          View Original Posting
                        </a>
                      ) : null}
                    </div>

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
                        })
                      }
                      className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium ${
                        isSaved
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "border border-slate-300 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {isSaved
                        ? "Saved"
                        : savingKey === key
                          ? "Saving..."
                          : "Save"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
