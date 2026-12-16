"use client";

import type { ProfileOverviewDraft } from "@/components/profile/profile-overview-tab";
import type {
  ProfileEvidenceDto,
  UploadedDocumentDto,
} from "@/lib/services/document-service";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import { Button } from "@/components/ui/button";

export function LiveProfilePreview({
  draft,
  savedProfile,
  documents,
  evidences,
  readinessPercent,
  showHandoff,
  saving,
  onFindMatches,
}: {
  draft: ProfileOverviewDraft;
  savedProfile: CandidateProfileDto;
  documents: UploadedDocumentDto[];
  evidences: ProfileEvidenceDto[];
  readinessPercent: number;
  showHandoff: boolean;
  saving: boolean;
  onFindMatches: () => void;
}) {
  const displayName = draft.name.trim() || "Student";
  const targetRole = draft.targetRole.trim();
  const skills = draft.skills;
  const profileReady = Boolean(targetRole) && skills.length > 0;
  const expCount =
    savedProfile.experienceRecords.length + savedProfile.projectRecords.length;
  const confirmedCount = evidences.filter(
    (e) => e.status === "user_confirmed" || e.status === "verified"
  ).length;

  return (
    <aside
      aria-label="Live profile preview"
      className="rounded-[12px] border border-[var(--ink-panel-frame)] bg-[var(--ink-panel)] p-4 sm:p-5 space-y-3 lg:sticky lg:top-[calc(56px+24px)]"
    >
      {/* Top Specimen Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-panel-muted)]">
          Live profile preview · Side by side
        </span>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-panel-matched)]">
          {profileReady ? "Synced" : `${readinessPercent}% ready`}
        </span>
      </div>

      {/* Crisp White Candidate Specimen Card */}
      <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              Candidate specimen
            </span>
            <h3 className="font-serif-display text-2xl leading-tight text-[var(--ink)] truncate mt-0.5">
              {displayName}
            </h3>
            <p
              className={`text-xs mt-0.5 truncate ${
                targetRole
                  ? "font-medium text-[var(--ink-secondary)]"
                  : "text-[var(--ink-muted)]"
              }`}
            >
              {targetRole || "Waiting for your target role..."}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-[6px] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
              profileReady
                ? "border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] text-[var(--status-matched-fg)]"
                : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--ink-muted)]"
            }`}
          >
            {profileReady ? "Ready" : "Draft"}
          </span>
        </div>

        {/* Academic Timeline */}
        <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Academic timeline
            </span>
            <p className="text-xs font-medium text-[var(--ink)] truncate mt-0.5">
              {draft.educationLevel || "Undergraduate"} · Class of{" "}
              <span className="tabular-mono">{draft.graduationYear || "2027"}</span>
            </p>
          </div>
          {draft.location.trim() ? (
            <span className="text-[11px] font-mono text-[var(--ink-muted)] shrink-0">
              {draft.location}
            </span>
          ) : null}
        </div>

        {/* CV & Evidence */}
        <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              CV &amp; evidence
            </span>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              {documents.length > 0
                ? `${documents.length} uploaded · ${expCount} records`
                : "Upload a PDF or DOCX to extract"}
            </p>
          </div>
          {confirmedCount > 0 ? (
            <span className="font-mono text-[10px] font-semibold text-[var(--status-matched-fg)] shrink-0">
              {confirmedCount} verified ✓
            </span>
          ) : null}
        </div>

        {/* Extracted Skills & Tools */}
        <div className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2.5 space-y-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
            Skills &amp; tools ({skills.length})
          </span>
          {skills.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {skills.slice(0, 12).map((skill) => (
                <span
                  key={skill}
                  className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-matched-fg)]"
                >
                  {skill}
                </span>
              ))}
              {skills.length > 12 ? (
                <span className="text-[11px] text-[var(--ink-muted)]">
                  +{skills.length - 12} more
                </span>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">
              Skills appear here as you upload or type.
            </p>
          )}
        </div>
      </div>

      {/* Handoff Footer inside Specimen Panel */}
      {showHandoff && profileReady ? (
        <div className="rounded-[10px] border border-[var(--ink-panel-frame)] bg-black/20 p-4 space-y-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[var(--ink-panel-matched)]">
              Finish! Your profile is ready.
            </p>
            <p className="text-xs text-[var(--ink-panel-muted)]">
              Now you can search for matching jobs based on your CV and profile.
            </p>
          </div>
          <Button
            variant="secondary"
            size="md"
            disabled={saving}
            onClick={onFindMatches}
            className="w-full min-h-[44px] sm:min-h-[38px] bg-[var(--ink-panel-fg)] text-[var(--ink-panel)] border-transparent hover:opacity-90"
          >
            {saving ? "Saving..." : "Search My Matches in Discover →"}
          </Button>
        </div>
      ) : (
        <div className="px-1 flex items-center justify-between text-[11px] font-mono text-[var(--ink-panel-muted)]">
          <span>Add role &amp; skills to unlock Discover</span>
          <span>2 / 3</span>
        </div>
      )}
    </aside>
  );
}
