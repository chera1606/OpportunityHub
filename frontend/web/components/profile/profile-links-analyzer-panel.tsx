"use client";

import { useState, useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api-browser";
import type { ProfileLinksAnalysisResult } from "@/lib/types/ai";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { UI_TEXTAREA_CLASS } from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";

const STORAGE_KEY = "oh_profile_links_analysis_v1";
const STORAGE_EVENT = "oh-profile-links-storage";

type AnalysisSourceTab = "combined" | "github" | "linkedin";

interface StoredProfileLinksAnalysis {
  result: ProfileLinksAnalysisResult;
  analyzedAt: string;
}

let cachedRaw: string | null = null;
let cachedAnalysis: StoredProfileLinksAnalysis | null = null;

function readStoredAnalysis(): StoredProfileLinksAnalysis | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedAnalysis;
    cachedRaw = raw;
    if (!raw) {
      cachedAnalysis = null;
      return null;
    }
    const parsed = JSON.parse(raw) as StoredProfileLinksAnalysis;
    cachedAnalysis =
      parsed?.result && typeof parsed.result.summary === "string"
        ? parsed
        : null;
    return cachedAnalysis;
  } catch {
    return null;
  }
}

function subscribeStoredAnalysis(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(STORAGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(STORAGE_EVENT, onStoreChange);
  };
}

export function ProfileLinksAnalyzerPanel({
  githubUrl,
  linkedinUrl,
  currentSkills,
  onAddSkills,
}: {
  githubUrl: string;
  linkedinUrl: string;
  currentSkills: string[];
  onAddSkills: (skills: string[]) => void;
}) {
  const [showLinkedinPaste, setShowLinkedinPaste] = useState(false);
  const [linkedinText, setLinkedinText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveResult, setLiveResult] = useState<ProfileLinksAnalysisResult | null>(
    null
  );
  const [liveAnalyzedAt, setLiveAnalyzedAt] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AnalysisSourceTab>("combined");

  const stored = useSyncExternalStore(
    subscribeStoredAnalysis,
    readStoredAnalysis,
    () => null
  );
  const result = liveResult ?? stored?.result ?? null;
  const analyzedAt = liveAnalyzedAt ?? stored?.analyzedAt ?? null;

  const hasAnyInput = Boolean(
    githubUrl.trim() || linkedinUrl.trim() || linkedinText.trim()
  );

  async function handleAnalyze() {
    if (!hasAnyInput) {
      setError("Add a GitHub URL, LinkedIn URL, or paste LinkedIn text first.");
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const data = await apiFetch<{ analysis: ProfileLinksAnalysisResult }>(
        "/api/profile/analyze-links",
        {
          method: "POST",
          body: JSON.stringify({
            githubUrl: githubUrl.trim() || null,
            linkedinUrl: linkedinUrl.trim() || null,
            linkedinText: linkedinText.trim() || null,
          }),
        }
      );
      setLiveResult(data.analysis);
      const nowIso = new Date().toISOString();
      setLiveAnalyzedAt(nowIso);
      setActiveTab("combined");
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ result: data.analysis, analyzedAt: nowIso })
        );
        window.dispatchEvent(new Event(STORAGE_EVENT));
      } catch {
        // Non-blocking if localStorage is unavailable
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not analyze GitHub or LinkedIn links right now."
      );
    } finally {
      setAnalyzing(false);
    }
  }

  const activeSkills = result
    ? activeTab === "github" && result.github_breakdown
      ? result.github_breakdown.skills
      : activeTab === "linkedin" && result.linkedin_breakdown
        ? result.linkedin_breakdown.skills
        : result.extracted_skills
    : [];

  const activeHeadline = result
    ? activeTab === "github" && result.github_breakdown
      ? result.github_breakdown.headline
      : activeTab === "linkedin" && result.linkedin_breakdown
        ? result.linkedin_breakdown.headline
        : result.headline
    : null;

  const activeSummary = result
    ? activeTab === "github" && result.github_breakdown
      ? result.github_breakdown.summary
      : activeTab === "linkedin" && result.linkedin_breakdown
        ? result.linkedin_breakdown.summary
        : result.summary
    : "";

  const normalizedExisting = new Set(
    currentSkills.map((s) => s.trim().toLowerCase())
  );
  const newSkills = activeSkills.filter(
    (skill) => !normalizedExisting.has(skill.trim().toLowerCase())
  );

  return (
    <div className="mt-5 rounded-[10px] border border-[var(--border)] bg-[var(--canvas)] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <svg
              className="h-4 w-4 text-[var(--accent)] shrink-0"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.7}
              aria-hidden="true"
            >
              <path
                d="M10 2.5 11.8 7l4.7 1.8-4.7 1.8L10 15.3 8.2 10.6 3.5 8.8 8.2 7 10 2.5Z"
                strokeLinejoin="round"
              />
            </svg>
            <h3 className="text-sm font-semibold text-[var(--ink)]">
              GitHub &amp; LinkedIn profile intelligence
            </h3>
          </div>
          <p className="text-xs text-[var(--ink-secondary)] max-w-[65ch]">
            Let the AI inspect your public repositories and LinkedIn background to
            surface verified skills, standout projects, and portfolio gaps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowLinkedinPaste((prev) => !prev)}
          >
            {showLinkedinPaste ? "Hide LinkedIn text" : "Paste LinkedIn text"}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!hasAnyInput || analyzing}
            onClick={() => void handleAnalyze()}
          >
            {analyzing ? "Analyzing profile..." : "Analyze with AI"}
          </Button>
        </div>
      </div>

      {showLinkedinPaste ? (
        <div className="space-y-1.5">
          <label
            htmlFor="profile-linkedin-paste"
            className="block text-xs font-medium text-[var(--ink-secondary)]"
          >
            LinkedIn About / Experience text (optional fallback if LinkedIn blocks automated fetch)
          </label>
          <textarea
            id="profile-linkedin-paste"
            rows={4}
            value={linkedinText}
            onChange={(e) => setLinkedinText(e.target.value)}
            placeholder="Paste your LinkedIn About, Experience, or Skills section here..."
            className={UI_TEXTAREA_CLASS}
          />
        </div>
      ) : null}

      {error ? <InlineStatus variant="error" message={error} /> : null}

      {result ? (
        <div className="space-y-4 border-t border-[var(--border)] pt-4">
          {result.warnings.length > 0 ? (
            <div className="space-y-2">
              {result.warnings.map((warning) => (
                <InlineStatus
                  key={warning}
                  variant="info"
                  message={warning}
                  actionLabel={!showLinkedinPaste ? "Paste LinkedIn text" : undefined}
                  onAction={!showLinkedinPaste ? () => setShowLinkedinPaste(true) : undefined}
                />
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Analyzed source view"
              className="flex flex-wrap items-center gap-2 text-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "combined"}
                onClick={() => setActiveTab("combined")}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium border transition-colors ${
                  activeTab === "combined"
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                }`}
              >
                Combined
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "github"}
                disabled={!result.github_analyzed}
                onClick={() => setActiveTab("github")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium border transition-colors ${
                  !result.github_analyzed
                    ? "border-transparent bg-[var(--surface-muted)] text-[var(--ink-muted)] cursor-not-allowed"
                    : activeTab === "github"
                      ? "cursor-pointer border-[var(--accent)] bg-[var(--status-matched-bg)] text-[var(--status-matched-fg)]"
                      : "cursor-pointer border-[var(--status-matched-border)] bg-[var(--surface)] text-[var(--status-matched-fg)] hover:bg-[var(--status-matched-bg)]"
                }`}
              >
                {result.github_analyzed
                  ? `GitHub analyzed${result.github_username ? ` (@${result.github_username})` : ""}`
                  : "GitHub not analyzed"}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "linkedin"}
                disabled={!result.linkedin_analyzed}
                onClick={() => setActiveTab("linkedin")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium border transition-colors ${
                  !result.linkedin_analyzed
                    ? "border-transparent bg-[var(--surface-muted)] text-[var(--ink-muted)] cursor-not-allowed"
                    : activeTab === "linkedin"
                      ? "cursor-pointer border-[var(--accent)] bg-[var(--status-matched-bg)] text-[var(--status-matched-fg)]"
                      : "cursor-pointer border-[var(--status-matched-border)] bg-[var(--surface)] text-[var(--status-matched-fg)] hover:bg-[var(--status-matched-bg)]"
                }`}
              >
                {result.linkedin_analyzed
                  ? "LinkedIn analyzed"
                  : "LinkedIn not analyzed"}
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)]">
              {analyzedAt ? (
                <span>
                  Saved {new Date(analyzedAt).toLocaleDateString()}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setLiveResult(null);
                  setLiveAnalyzedAt(null);
                  setActiveTab("combined");
                  try {
                    window.localStorage.removeItem(STORAGE_KEY);
                    window.dispatchEvent(new Event(STORAGE_EVENT));
                  } catch {
                    // Ignore
                  }
                }}
                className="cursor-pointer underline hover:text-[var(--ink)]"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {activeHeadline ? (
              <p className="text-sm font-semibold text-[var(--ink)]">
                {activeHeadline}
              </p>
            ) : null}
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-[70ch]">
              {activeSummary}
            </p>
          </div>

          {activeSkills.length > 0 ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  Detected skills
                </h4>
                {newSkills.length > 0 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onAddSkills(newSkills)}
                  >
                    Add {newSkills.length} new skill{newSkills.length === 1 ? "" : "s"}
                  </Button>
                ) : (
                  <span className="text-xs text-[var(--status-matched-fg)] font-medium">
                    All detected skills are in your profile
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeSkills.map((skill) => {
                  const alreadyAdded = normalizedExisting.has(
                    skill.trim().toLowerCase()
                  );
                  return (
                    <Chip
                      key={skill}
                      label={alreadyAdded ? skill : `+ ${skill}`}
                      selected={alreadyAdded}
                      onClick={
                        alreadyAdded ? undefined : () => onAddSkills([skill])
                      }
                    />
                  );
                })}
              </div>
            </div>
          ) : null}

          {activeTab !== "linkedin" && result.top_projects.length > 0 ? (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                Top repositories
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {result.top_projects.map((repo) => (
                  <div
                    key={repo.name}
                    className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-3 flex flex-col justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        {repo.url ? (
                          <a
                            href={repo.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sm font-semibold text-[var(--accent)] hover:underline break-all"
                          >
                            {repo.name}
                          </a>
                        ) : (
                          <span className="text-sm font-semibold text-[var(--ink)] break-all">
                            {repo.name}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-xs font-mono text-[var(--ink-muted)] shrink-0 tabular-nums">
                          {repo.stars}
                          <svg
                            className="h-3 w-3 text-[var(--ink-muted)]"
                            viewBox="0 0 16 16"
                            fill="currentColor"
                            aria-hidden="true"
                          >
                            <path d="M8 1.5l2.06 4.17 4.6.67-3.33 3.24.79 4.58L8 12l-4.12 2.16.79-4.58L1.34 6.34l4.6-.67L8 1.5z" />
                          </svg>
                        </span>
                      </div>
                      {repo.description ? (
                        <p className="text-xs text-[var(--ink-secondary)] line-clamp-2">
                          {repo.description}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {repo.language ? (
                        <span className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                          {repo.language}
                        </span>
                      ) : null}
                      {repo.topics.slice(0, 3).map((topic) => (
                        <span
                          key={topic}
                          className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--ink-muted)]"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {activeTab === "github" &&
          result.github_breakdown &&
          result.github_breakdown.highlights.length > 0 ? (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                GitHub highlights
              </h4>
              <ul className="space-y-1 text-xs text-[var(--ink-secondary)] list-disc pl-4">
                {result.github_breakdown.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {activeTab === "linkedin" &&
          result.linkedin_breakdown &&
          result.linkedin_breakdown.highlights.length > 0 ? (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                LinkedIn highlights
              </h4>
              <ul className="space-y-1 text-xs text-[var(--ink-secondary)] list-disc pl-4">
                {result.linkedin_breakdown.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {activeTab === "combined" &&
          (result.strengths.length > 0 || result.gaps_and_suggestions.length > 0) ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {result.strengths.length > 0 ? (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    Portfolio strengths
                  </h4>
                  <ul className="space-y-1 text-xs text-[var(--ink-secondary)] list-disc pl-4">
                    {result.strengths.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {result.gaps_and_suggestions.length > 0 ? (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    Next improvements
                  </h4>
                  <ul className="space-y-1 text-xs text-[var(--ink-secondary)] list-disc pl-4">
                    {result.gaps_and_suggestions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
