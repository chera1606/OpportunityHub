"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type { EmailAccountDto } from "@/lib/email/types";
import type {
  ProfileEvidenceDto,
  UploadedDocumentDto,
} from "@/lib/services/document-service";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import type { WorkAuthorizationRecord } from "@/lib/types/ai";
import { ProfileDocumentsTab } from "@/components/profile/profile-documents-tab";
import {
  ProfileOverviewTab,
  type ProfileOverviewDraft,
} from "@/components/profile/profile-overview-tab";
import { ProfilePreferencesTab } from "@/components/profile/profile-preferences-tab";
import { LiveProfilePreview } from "@/components/profile/live-profile-preview";
import { InlineProfileBuilder } from "@/components/onboarding/inline-profile-builder";
import { Button } from "@/components/ui/button";
import { InlineStatus } from "@/components/ui/inline-status";
import { PageHeader } from "@/components/ui/page-header";
import { SaveBar } from "@/components/ui/save-bar";
import { StatusPill } from "@/components/ui/status-pill";
import { Tabs } from "@/components/ui/tabs";
import { Toast } from "@/components/ui/toast";

type ProfileTab = "overview" | "documents" | "preferences";

function buildOverviewDraft(p: CandidateProfileDto): ProfileOverviewDraft {
  return {
    name: p.name,
    targetRole: p.targetRole,
    location: p.location ?? "",
    graduationYear: String(p.graduationYear),
    educationLevel: p.educationLevel || "Undergraduate",
    experienceYears:
      p.experienceYears !== null && p.experienceYears !== undefined
        ? String(p.experienceYears)
        : "",
    skills: p.skills,
    githubUrl: p.githubUrl ?? "",
    linkedinUrl: p.linkedinUrl ?? "",
    languagesText: p.languages.join(", "),
    certificationsText: p.certifications.join(", "),
  };
}

function ProfileReadinessRing({
  percent,
  size = 56,
}: {
  percent: number;
  size?: number;
}) {
  const stroke = size >= 64 ? 6 : 4.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (percent / 100) * c;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={`Profile readiness ${percent}%`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-subtle)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center tabular-mono text-sm font-semibold text-[var(--ink)]">
        {percent}%
      </span>
    </div>
  );
}

export function ProfileWorkspace({
  initialProfile,
  initialDocuments,
  initialEvidences,
  returnTo = null,
  initialEmailAccounts = [],
  gmailConfigured = false,
  gmailConnectedEmail = null,
  gmailOauthError = null,
  firstRun = false,
}: {
  initialProfile: CandidateProfileDto;
  initialDocuments: UploadedDocumentDto[];
  initialEvidences: ProfileEvidenceDto[];
  returnTo?: string | null;
  initialEmailAccounts?: EmailAccountDto[];
  gmailConfigured?: boolean;
  gmailConnectedEmail?: string | null;
  gmailOauthError?: string | null;
  firstRun?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTabParam = searchParams.get("tab");
  const resolvedUrlTab: ProfileTab =
    rawTabParam === "documents" || rawTabParam === "preferences"
      ? rawTabParam
      : "overview";
  const [prevUrlTab, setPrevUrlTab] = useState<ProfileTab>(resolvedUrlTab);
  const [activeTab, setActiveTab] = useState<ProfileTab>(resolvedUrlTab);
  if (resolvedUrlTab !== prevUrlTab) {
    setPrevUrlTab(resolvedUrlTab);
    setActiveTab(resolvedUrlTab);
  }

  const [savedProfile, setSavedProfile] = useState(initialProfile);
  const [documents, setDocuments] = useState(initialDocuments);
  const [evidences, setEvidences] = useState(initialEvidences);

  const [overviewDraft, setOverviewDraft] = useState(() =>
    buildOverviewDraft(initialProfile)
  );
  const [workAuthorizations, setWorkAuthorizations] = useState<
    WorkAuthorizationRecord[]
  >(initialProfile.workAuthorizations ?? []);
  const [cvText, setCvText] = useState(initialProfile.cvText ?? "");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 4500);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const pendingReviewCount = evidences.filter(
    (e) => e.status === "document_extracted"
  ).length;

  const readiness = useMemo(() => {
    const hasCore =
      Boolean(overviewDraft.targetRole.trim()) && overviewDraft.skills.length > 0;
    const hasCvOrExp = Boolean(
      savedProfile.cvFileName ||
        cvText.trim() ||
        savedProfile.experienceRecords.length > 0
    );
    const hasAuth = workAuthorizations.length > 0;
    const allReviewed = pendingReviewCount === 0;
    const hasLinks = Boolean(
      overviewDraft.githubUrl.trim() || overviewDraft.linkedinUrl.trim()
    );

    const checks = [hasCore, hasCvOrExp, hasAuth, allReviewed, hasLinks];
    const percent = Math.round((checks.filter(Boolean).length / 5) * 100);
    const nextStep = !hasCore
      ? "Next: add your target role and core skills in Overview."
      : !allReviewed
        ? `Next: review ${pendingReviewCount} extracted CV item(s) in Documents & evidence.`
        : !hasAuth
          ? "Next: confirm your work authorization in Preferences."
          : !hasLinks
            ? "Optional: add GitHub or LinkedIn so drafts include verified links."
            : "Profile verified and ready for high-confidence matching.";

    return {
      percent,
      nextStep,
      checkpoints: [
        { label: "Role & skills", ok: hasCore, tab: "overview" as ProfileTab },
        { label: "CV / experience", ok: hasCvOrExp, tab: "documents" as ProfileTab },
        { label: "Evidence reviewed", ok: allReviewed, tab: "documents" as ProfileTab },
        { label: "Work authorization", ok: hasAuth, tab: "preferences" as ProfileTab },
      ],
    };
  }, [overviewDraft, workAuthorizations, cvText, savedProfile, pendingReviewCount]);

  function handleTabChange(nextTab: ProfileTab) {
    setActiveTab(nextTab);
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === "overview") params.delete("tab");
    else params.set("tab", nextTab);
    const q = params.toString();
    window.history.replaceState(null, "", `/profile${q ? `?${q}` : ""}`);
  }

  async function handleSaveProfile(): Promise<boolean> {
    setErrorMsg(null);
    const parsedYear = Number.parseInt(overviewDraft.graduationYear, 10);
    if (!Number.isInteger(parsedYear)) {
      setErrorMsg("Graduation year must be a valid integer.");
      return false;
    }
    const parsedExp =
      overviewDraft.experienceYears.trim() === ""
        ? null
        : Number.parseFloat(overviewDraft.experienceYears);
    if (
      parsedExp !== null &&
      (Number.isNaN(parsedExp) || parsedExp < 0 || parsedExp > 60)
    ) {
      setErrorMsg("Years of experience must be between 0 and 60.");
      return false;
    }

    setSaving(true);
    try {
      const data = await apiFetch<{ profile: CandidateProfileDto }>(
        "/api/profile",
        {
          method: "PUT",
          body: JSON.stringify({
            name: overviewDraft.name,
            targetRole: overviewDraft.targetRole,
            location: overviewDraft.location,
            graduationYear: parsedYear,
            educationLevel: overviewDraft.educationLevel,
            skills: overviewDraft.skills,
            githubUrl: overviewDraft.githubUrl.trim() || null,
            linkedinUrl: overviewDraft.linkedinUrl.trim() || null,
            cvFileName: savedProfile.cvFileName ?? null,
            cvText,
            experienceYears: parsedExp,
            workAuthorizations,
            languages: overviewDraft.languagesText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            certifications: overviewDraft.certificationsText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          }),
        }
      );
      setSavedProfile(data.profile);
      setOverviewDraft(buildOverviewDraft(data.profile));
      setWorkAuthorizations(data.profile.workAuthorizations ?? []);
      setCvText(data.profile.cvText ?? "");
      setDirty(false);
      setToastMsg("Profile saved. Eligibility checks will use your updates.");
      startTransition(() => {
        router.refresh();
      });
      return true;
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not save your profile right now."
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAndContinue() {
    const ok = await handleSaveProfile();
    if (ok) {
      router.push(returnTo ?? "/dashboard");
    }
  }

  function handleDiscard() {
    setOverviewDraft(buildOverviewDraft(savedProfile));
    setWorkAuthorizations(savedProfile.workAuthorizations ?? []);
    setCvText(savedProfile.cvText ?? "");
    setDirty(false);
    setErrorMsg(null);
  }

  function handleCopySummary() {
    const lines = [
      `${overviewDraft.name || "Student"} — ${overviewDraft.targetRole || "Target role not set"}`,
      `Readiness: ${readiness.percent}% verified`,
      `Education: ${overviewDraft.educationLevel} (Class of ${overviewDraft.graduationYear})`,
      overviewDraft.skills.length > 0
        ? `Skills: ${overviewDraft.skills.slice(0, 10).join(", ")}`
        : null,
      overviewDraft.githubUrl.trim()
        ? `GitHub: ${overviewDraft.githubUrl.trim()}`
        : null,
      overviewDraft.linkedinUrl.trim()
        ? `LinkedIn: ${overviewDraft.linkedinUrl.trim()}`
        : null,
    ].filter(Boolean);
    void navigator.clipboard?.writeText(lines.join("\n"));
    setToastMsg("Copied profile readiness summary to clipboard.");
  }

  const welcomeMode = searchParams.get("welcome") === "1";
  const classicOverride = searchParams.get("classic") === "1";

  if (welcomeMode && !classicOverride) {
    return (
      <InlineProfileBuilder
        profile={savedProfile}
        onBackToIntro={() => router.push("/welcome")}
        onComplete={() => {
          void apiFetch("/api/onboarding", {
            method: "POST",
            body: JSON.stringify({ action: "complete" }),
          })
            .catch(() => undefined)
            .finally(() => {
              router.push(returnTo ?? "/dashboard");
              router.refresh();
            });
        }}
      />
    );
  }

  return (
    <div
      className={
        welcomeMode
          ? "space-y-6 rounded-[12px] p-1 sm:p-2"
          : "space-y-6"
      }
      style={
        welcomeMode
          ? {
              backgroundImage:
                "linear-gradient(to right, var(--grid-hairline) 1px, transparent 1px), linear-gradient(to bottom, var(--grid-hairline) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }
          : undefined
      }
    >
      {welcomeMode ? (
        <header className="space-y-4 border-b border-[var(--border)] pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
              Welcome to your hub
            </span>
            <ol
              aria-label="Setup progress"
              className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em]"
            >
              <li className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-1 text-[var(--status-matched-fg)]">
                1. Signed in ✓
              </li>
              <li aria-hidden="true" className="text-[var(--ink-muted)]">→</li>
              <li className="rounded-[6px] border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-1 text-[var(--accent)]">
                2. Build profile
              </li>
              <li aria-hidden="true" className="text-[var(--ink-muted)]">→</li>
              <li className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[var(--ink-muted)]">
                3. Discover
              </li>
            </ol>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5 max-w-2xl">
              <h1 className="font-serif-display text-3xl sm:text-4xl leading-[1.08] tracking-tight text-[var(--ink)]">
                Upload your CV, watch your{" "}
                <em className="italic text-[var(--accent)]">verified profile</em>{" "}
                build live.
              </h1>
              <p className="text-sm text-[var(--ink-secondary)] text-pretty">
                Upload your CV or fill your details below—your profile assembles side-by-side so you can confirm every field and jump straight to your matches.
              </p>
            </div>
            {Boolean(overviewDraft.targetRole.trim()) &&
            overviewDraft.skills.length > 0 ? (
              <Button
                variant="primary"
                size="sm"
                disabled={saving}
                onClick={() => void handleSaveAndContinue()}
                className="min-h-[44px] sm:min-h-[38px] shrink-0"
              >
                {saving ? "Saving..." : "Search My Matches in Discover →"}
              </Button>
            ) : null}
          </div>
        </header>
      ) : (
        <PageHeader
          eyebrow="CANDIDATE PROFILE"
          title="Profile"
          description={readiness.nextStep}
          backHref={returnTo}
          backLabel="Return to Discover"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopySummary}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Copy summary
            </Button>
          }
        />
      )}

      {errorMsg ? <InlineStatus variant="error" message={errorMsg} /> : null}

      <div
        className={`grid gap-6 ${
          welcomeMode
            ? "lg:grid-cols-[minmax(0,1fr)_340px]"
            : "lg:grid-cols-[300px_minmax(0,1fr)]"
        }`}
      >
        {!welcomeMode ? (
        <aside className="space-y-4 self-start lg:sticky lg:top-20">
          <section className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center gap-4">
              <ProfileReadinessRing percent={readiness.percent} size={64} />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[var(--ink)]">
                  Profile strength
                </h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Used by eligibility engine
                </p>
              </div>
            </div>

            <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Next best action
              </p>
              <p className="mt-1 text-xs font-medium leading-relaxed text-[var(--ink)] text-pretty">
                {readiness.nextStep}
              </p>
            </div>

            <div className="space-y-2" role="group" aria-label="Readiness checkpoints">
              {readiness.checkpoints.map((cp) => {
                const isActive = activeTab === cp.tab;
                return (
                  <button
                    key={cp.label}
                    type="button"
                    onClick={() => handleTabChange(cp.tab)}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[8px] border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      isActive
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]"
                    }`}
                  >
                    <span className="truncate font-medium text-[var(--ink)]">
                      {cp.label}
                    </span>
                    <StatusPill
                      token={cp.ok ? "MATCHED" : "NEEDS_CONFIRMATION"}
                      label={cp.ok ? "Ready" : "Check"}
                    />
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              Workspace status
            </h2>
            <div className="mt-3 divide-y divide-[var(--border)]">
              <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="text-[var(--ink-secondary)]">Documents</span>
                <span className="tabular-mono font-semibold text-[var(--ink)]">
                  {documents.length}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="text-[var(--ink-secondary)]">Pending review</span>
                <span className="flex items-center gap-2">
                  <span className="tabular-mono font-semibold text-[var(--ink)]">
                    {pendingReviewCount}
                  </span>
                  {pendingReviewCount > 0 ? (
                    <StatusPill token="NEEDS_CONFIRMATION" label="Review" />
                  ) : null}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="text-[var(--ink-secondary)]">Work regions</span>
                <span className="tabular-mono font-semibold text-[var(--ink)]">
                  {workAuthorizations.length}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="text-[var(--ink-secondary)]">Gmail accounts</span>
                <span className="tabular-mono font-semibold text-[var(--ink)]">
                  {initialEmailAccounts.length}
                </span>
              </div>
            </div>
          </section>
        </aside>
        ) : null}

        <div className="min-w-0 space-y-5">
          {firstRun ? (
            <section className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                Step 1 of 2 · Build your profile
              </p>
              <h2 className="mt-2 font-serif-display text-2xl leading-tight tracking-tight text-[var(--ink)]">
                Upload your CV or enter your role &amp; skills
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--ink-secondary)]">
                Your live profile builds as you upload or type. Once ready, we&apos;ll take you straight to Discover to find matching jobs.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleTabChange("documents")}
                  className="min-h-[44px] sm:min-h-[36px]"
                >
                  Upload CV (PDF / DOCX)
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleSaveAndContinue()}
                  className="min-h-[44px] sm:min-h-[36px]"
                >
                  {saving ? "Saving..." : "Save & find matching jobs →"}
                </Button>
              </div>
            </section>
          ) : null}

          <Tabs
            ariaLabel="Profile sections"
            variant="underline"
            activeTab={activeTab}
            onChange={handleTabChange}
            items={[
              { id: "overview", label: "Overview" },
              {
                id: "documents",
                label: "Documents & evidence",
                count: pendingReviewCount > 0 ? pendingReviewCount : undefined,
              },
              { id: "preferences", label: "Preferences & Auth" },
            ]}
          />

          {activeTab === "overview" ? (
            <ProfileOverviewTab
              draft={overviewDraft}
              fieldMetadata={savedProfile.fieldMetadata ?? {}}
              onChange={(patch) => {
                setOverviewDraft((prev) => ({ ...prev, ...patch }));
                setDirty(true);
              }}
            />
          ) : activeTab === "documents" ? (
            <ProfileDocumentsTab
              documents={documents}
              evidences={evidences}
              onDocumentsChange={setDocuments}
              onEvidencesChange={setEvidences}
              onProfileUpdated={(updated) => {
                setSavedProfile(updated);
                if (!dirty) {
                  setOverviewDraft(buildOverviewDraft(updated));
                  setWorkAuthorizations(updated.workAuthorizations ?? []);
                  setCvText(updated.cvText ?? "");
                }
              }}
              onNotify={(msg) => setToastMsg(msg)}
            />
          ) : (
            <div className="space-y-6">
              <ProfilePreferencesTab
                workAuthorizations={workAuthorizations}
                cvText={cvText}
                onWorkAuthChange={(next) => {
                  setWorkAuthorizations(next);
                  setDirty(true);
                }}
                onCvTextChange={(next) => {
                  setCvText(next);
                  setDirty(true);
                }}
                initialEmailAccounts={initialEmailAccounts}
                gmailConfigured={gmailConfigured}
                gmailConnectedEmail={gmailConnectedEmail}
                gmailOauthError={gmailOauthError}
              />
            </div>
          )}
        </div>

        {welcomeMode ? (
          <LiveProfilePreview
            draft={overviewDraft}
            savedProfile={savedProfile}
            documents={documents}
            evidences={evidences}
            readinessPercent={readiness.percent}
            showHandoff={welcomeMode}
            saving={saving}
            onFindMatches={() => void handleSaveAndContinue()}
          />
        ) : null}
      </div>

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={() => void handleSaveProfile()}
        onDiscard={handleDiscard}
      />

      {toastMsg ? (
        <Toast message={toastMsg} onDismiss={() => setToastMsg(null)} />
      ) : null}
    </div>
  );
}
