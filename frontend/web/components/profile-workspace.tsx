"use client";

import { useEffect, useMemo, useState } from "react";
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
import { ConnectedAccountsSection } from "@/components/profile/connected-accounts-section";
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

function ProfileReadinessRing({ percent }: { percent: number }) {
  const size = 56;
  const stroke = 4.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (percent / 100) * c;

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
      <span className="absolute inset-0 flex items-center justify-center tabular-mono text-xs font-semibold text-[var(--ink)]">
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
}: {
  initialProfile: CandidateProfileDto;
  initialDocuments: UploadedDocumentDto[];
  initialEvidences: ProfileEvidenceDto[];
  returnTo?: string | null;
  initialEmailAccounts?: EmailAccountDto[];
  gmailConfigured?: boolean;
  gmailConnectedEmail?: string | null;
  gmailOauthError?: string | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    initialTabParam === "documents" || initialTabParam === "preferences"
      ? initialTabParam
      : "overview"
  );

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

  async function handleSaveProfile() {
    setErrorMsg(null);
    const parsedYear = Number.parseInt(overviewDraft.graduationYear, 10);
    if (!Number.isInteger(parsedYear)) {
      setErrorMsg("Graduation year must be a valid integer.");
      return;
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
      return;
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
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not save your profile right now."
      );
    } finally {
      setSaving(false);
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="WHO YOU ARE"
        title="Profile"
        description={readiness.nextStep}
        backHref={returnTo}
        backLabel="Return to opportunity"
        action={
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopySummary}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Copy summary
            </Button>
            <div className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2">
              <ProfileReadinessRing percent={readiness.percent} />
              <div className="text-xs">
                <p className="font-semibold text-[var(--ink)]">
                  Verification score
                </p>
                <p className="text-[var(--ink-secondary)]">
                  Used by eligibility engine
                </p>
              </div>
            </div>
          </div>
        }
        below={
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
            {readiness.checkpoints.map((cp) => (
              <button
                key={cp.label}
                type="button"
                onClick={() => handleTabChange(cp.tab)}
                className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-xs hover:border-[var(--border-strong)] transition-colors"
              >
                <span className="truncate font-medium text-[var(--ink)]">
                  {cp.label}
                </span>
                <StatusPill
                  token={cp.ok ? "MATCHED" : "NEEDS_CONFIRMATION"}
                  label={cp.ok ? "Ready" : "Check"}
                />
              </button>
            ))}
          </div>
        }
      />

      {errorMsg ? <InlineStatus variant="error" message={errorMsg} /> : null}

      <div className="overflow-x-auto pb-1">
        <Tabs
          ariaLabel="Profile sections"
          variant="segmented"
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
      </div>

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
          <ConnectedAccountsSection />
        </div>
      )}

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
