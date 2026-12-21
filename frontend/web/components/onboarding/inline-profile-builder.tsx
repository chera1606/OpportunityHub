"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type ChangeEvent } from "react";
import { useEventStream } from "@/hooks/use-event-stream";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type {
  ProfileEvidenceDto,
  UploadedDocumentDto,
} from "@/lib/services/document-service";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import { Button } from "@/components/ui/button";
import { InlineStatus } from "@/components/ui/inline-status";
import {
  UI_INPUT_CLASS,
  UI_SELECT_CLASS,
  UI_TEXTAREA_CLASS,
} from "@/components/ui/form-field";

interface DocumentsCenterResponse {
  documents: UploadedDocumentDto[];
  evidences: ProfileEvidenceDto[];
}

interface RecordRow {
  id: string;
  section: "IDENTITY" | "EDUCATION" | "SKILLS" | "EXPERIENCE";
  fieldLabel: string;
  value: string;
  originalValue: string;
  pageLabel: string;
  snippet: string;
  evidenceId?: string;
  coreKey?:
    | "name"
    | "location"
    | "targetRole"
    | "educationLevel"
    | "graduationYear";
  isSkill?: boolean;
}

function formatEvidenceValue(val: unknown): string {
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        return formatEvidenceValue(JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  if (typeof val === "number") return String(val);
  if (!val || typeof val !== "object") return "";
  const obj = val as Record<string, unknown>;
  if (typeof obj.role === "string" && typeof obj.organization === "string") {
    return `${obj.role} at ${obj.organization}`;
  }
  if (typeof obj.degree === "string" || typeof obj.institution === "string") {
    const degreePart = [obj.degree, obj.field_of_study]
      .filter((x): x is string => typeof x === "string" && Boolean(x.trim()))
      .join(" ");
    const inst =
      typeof obj.institution === "string" ? obj.institution.trim() : "";
    const yr =
      typeof obj.graduation_year === "number" ||
      typeof obj.graduation_year === "string"
        ? ` (${obj.graduation_year})`
        : "";
    return `${[degreePart, inst].filter(Boolean).join(" — ")}${yr}`;
  }
  for (const key of [
    "targetRole",
    "target_role",
    "location",
    "educationLevel",
    "education_level",
    "graduationYear",
    "graduation_year",
    "fullName",
    "full_name",
    "skill",
    "title",
    "name",
    "value",
    "summary",
  ]) {
    const candidate = obj[key];
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      return String(candidate);
    }
  }
  if (typeof obj.language === "string") {
    return obj.proficiency ? `${obj.language} (${obj.proficiency})` : obj.language;
  }
  const firstPrimitive = Object.values(obj).find(
    (v) =>
      (typeof v === "string" && v.trim().length > 0) ||
      (typeof v === "number" && Number.isFinite(v))
  );
  return firstPrimitive !== undefined ? String(firstPrimitive).trim() : "";
}

function mapEvidenceToSection(
  ev: ProfileEvidenceDto
): RecordRow["section"] {
  const cat = ev.category.toLowerCase();
  const key = ev.attributeKey.toLowerCase();
  if (cat.includes("skill") || key.includes("skill")) return "SKILLS";
  if (cat.includes("edu") || key.includes("grad") || key.includes("degree")) {
    return "EDUCATION";
  }
  if (
    cat.includes("exp") ||
    cat.includes("proj") ||
    key.includes("role") ||
    key.includes("exp")
  ) {
    return "EXPERIENCE";
  }
  return "IDENTITY";
}

export function InlineProfileBuilder({
  profile,
  onComplete,
  onBackToIntro,
}: {
  profile: CandidateProfileDto;
  onComplete: () => void;
  onSkip?: () => void;
  onBackToIntro: () => void;
}) {
  const router = useRouter();
  const docStream = useEventStream();

  const [mode, setMode] = useState<"cv" | "paste" | "manual">("cv");
  const [name, setName] = useState(() => formatEvidenceValue(profile.name) || "");
  const [location, setLocation] = useState(
    () => formatEvidenceValue(profile.location) || ""
  );
  const [targetRole, setTargetRole] = useState(
    () => formatEvidenceValue(profile.targetRole) || ""
  );
  const [educationLevel, setEducationLevel] = useState(
    () => formatEvidenceValue(profile.educationLevel) || "Undergraduate"
  );
  const [graduationYear, setGraduationYear] = useState(
    String(profile.graduationYear || 2027)
  );
  const [skills, setSkills] = useState<string[]>(profile.skills);
  const [newSkillInput, setNewSkillInput] = useState("");
  const [cvText, setCvText] = useState(profile.cvText || "");
  const [uploadedDoc, setUploadedDoc] = useState<UploadedDocumentDto | null>(
    null
  );
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [evidences, setEvidences] = useState<ProfileEvidenceDto[]>([]);
  const [evidenceEdits, setEvidenceEdits] = useState<Record<string, string>>(
    {}
  );
  const [recordRevealed, setRecordRevealed] = useState(() =>
    Boolean(
      profile.targetRole?.trim() ||
        profile.skills.length > 0 ||
        profile.cvText?.trim()
    )
  );
  const [selectedRowId, setSelectedRowId] = useState<string>("core-targetRole");
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSelectedFileName(file.name);
    setRecordRevealed(true);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("documentKind", "cv");

    await docStream.start({
      url: "/api/profile/documents/stream",
      body: formData,
      onDone: async () => {
        try {
          const [freshDocs, freshProfile] = await Promise.all([
            apiFetch<DocumentsCenterResponse>("/api/profile/documents", {
              method: "GET",
            }),
            apiFetch<{ profile: CandidateProfileDto }>("/api/profile", {
              method: "GET",
            }),
          ]);
          const latestDoc = freshDocs.documents[0] ?? null;
          setUploadedDoc(latestDoc);
          setEvidences(freshDocs.evidences);

          // Auto-fill core fields visibly from profile & extracted evidences
          const p = freshProfile.profile;
          let nextName = formatEvidenceValue(p.name) || name;
          let nextLoc = formatEvidenceValue(p.location) || location;
          let nextRole = formatEvidenceValue(p.targetRole) || targetRole;
          let nextLevel = formatEvidenceValue(p.educationLevel) || educationLevel;
          let nextYear = p.graduationYear ? String(p.graduationYear) : graduationYear;
          const skillSet = new Set<string>(p.skills);

          for (const ev of freshDocs.evidences) {
            if (ev.status === "rejected") continue;
            const formatted = formatEvidenceValue(ev.value);
            const k = ev.attributeKey.toLowerCase();
            if ((k === "name" || k === "full_name") && formatted && !nextName) {
              nextName = formatted;
            } else if (k === "location" && formatted && !nextLoc) {
              nextLoc = formatted;
            } else if (
              (k === "target_role" || k === "targetrole") &&
              formatted &&
              !nextRole
            ) {
              nextRole = formatted;
            } else if (
              (k === "education_level" || k === "educationlevel") &&
              formatted
            ) {
              nextLevel = formatted;
            } else if (
              (k === "graduation_year" || k === "graduationyear") &&
              formatted
            ) {
              nextYear = formatted;
            } else if (
              (ev.category.toLowerCase().includes("skill") ||
                k.includes("skill")) &&
              formatted
            ) {
              skillSet.add(formatted);
            }
          }

          setName(nextName);
          setLocation(nextLoc);
          setTargetRole(nextRole);
          setEducationLevel(nextLevel);
          setGraduationYear(nextYear);
          setSkills(Array.from(skillSet));
          if (p.cvText) setCvText(p.cvText);
          router.refresh();
        } catch {
          // Extraction completed even if secondary refresh fails
        }
      },
    });
  }

  const rows = useMemo<RecordRow[]>(() => {
    const result: RecordRow[] = [
      {
        id: "core-name",
        section: "IDENTITY",
        fieldLabel: "FULL NAME",
        value: name,
        originalValue: profile.name || "",
        pageLabel: uploadedDoc ? "PAGE 1" : "EDIT",
        snippet: name ? `Full name: ${name}` : "Click to enter your full name.",
        coreKey: "name",
      },
      {
        id: "core-location",
        section: "IDENTITY",
        fieldLabel: "LOCATION",
        value: location,
        originalValue: profile.location || "",
        pageLabel: uploadedDoc ? "PAGE 1" : "EDIT",
        snippet: location
          ? `Location: ${location}`
          : "City and country help match regional opportunities.",
        coreKey: "location",
      },
      {
        id: "core-targetRole",
        section: "IDENTITY",
        fieldLabel: "TARGET ROLE",
        value: targetRole,
        originalValue: profile.targetRole || "",
        pageLabel: "EDIT",
        snippet: targetRole
          ? `Aiming for: ${targetRole}`
          : "Add the role you are searching for (e.g. Software Engineering Intern).",
        coreKey: "targetRole",
      },
      {
        id: "core-educationLevel",
        section: "EDUCATION",
        fieldLabel: "LEVEL",
        value: educationLevel,
        originalValue: profile.educationLevel || "Undergraduate",
        pageLabel: uploadedDoc ? "PAGE 1" : "EDIT",
        snippet: `Education level: ${educationLevel}`,
        coreKey: "educationLevel",
      },
      {
        id: "core-graduationYear",
        section: "EDUCATION",
        fieldLabel: "GRADUATING",
        value: graduationYear,
        originalValue: String(profile.graduationYear || 2027),
        pageLabel: uploadedDoc ? "PAGE 1" : "EDIT",
        snippet: `Expected graduation year: ${graduationYear}`,
        coreKey: "graduationYear",
      },
    ];

    const seenEvKeys = new Set<string>();
    for (const ev of evidences) {
      if (ev.status === "rejected") continue;
      const formatted = formatEvidenceValue(ev.value);
      if (!formatted) continue;
      const section = mapEvidenceToSection(ev);
      // Avoid duplicating core identity/level/year or skills already in skills list
      if (section === "SKILLS") continue;
      const k = ev.attributeKey.toLowerCase();
      if (
        k === "name" ||
        k === "full_name" ||
        k === "location" ||
        k === "target_role" ||
        k === "targetrole" ||
        k === "education_level" ||
        k === "graduation_year"
      ) {
        continue;
      }
      if (seenEvKeys.has(`${section}:${formatted}`)) continue;
      seenEvKeys.add(`${section}:${formatted}`);

      const edited = evidenceEdits[ev.id];
      result.push({
        id: `ev-${ev.id}`,
        section,
        fieldLabel: ev.displayLabel.toUpperCase().slice(0, 18),
        value: edited !== undefined ? edited : formatted,
        originalValue: formatted,
        pageLabel: ev.pageNumber ? `PAGE ${ev.pageNumber}` : "EXTRACTED",
        snippet: ev.evidenceSnippet || formatted,
        evidenceId: ev.id,
      });
    }

    skills.forEach((sk, idx) => {
      result.push({
        id: `skill-${idx}-${sk}`,
        section: "SKILLS",
        fieldLabel: "SKILL",
        value: sk,
        originalValue: sk,
        pageLabel: uploadedDoc ? "PAGE 1" : "EDIT",
        snippet: `Skill: ${sk}`,
        isSkill: true,
      });
    });

    return result;
  }, [
    name,
    location,
    targetRole,
    educationLevel,
    graduationYear,
    skills,
    evidences,
    evidenceEdits,
    uploadedDoc,
    profile,
  ]);

  const filledRowsCount = rows.filter((r) => r.value.trim().length > 0).length;
  const selectedRow =
    rows.find((r) => r.id === selectedRowId) ?? rows[0] ?? null;

  function updateRowValue(row: RecordRow, nextVal: string) {
    if (row.coreKey === "name") setName(nextVal);
    else if (row.coreKey === "location") setLocation(nextVal);
    else if (row.coreKey === "targetRole") setTargetRole(nextVal);
    else if (row.coreKey === "educationLevel") setEducationLevel(nextVal);
    else if (row.coreKey === "graduationYear") setGraduationYear(nextVal);
    else if (row.evidenceId) {
      setEvidenceEdits((prev) => ({ ...prev, [row.evidenceId!]: nextVal }));
    } else if (row.isSkill) {
      setSkills((prev) =>
        prev
          .map((item) => (item === row.originalValue ? nextVal : item))
          .filter((item) => item.trim().length > 0)
      );
    }
  }

  function addSkill() {
    const clean = newSkillInput.trim();
    if (!clean) return;
    setSkills((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setNewSkillInput("");
  }

  const hasMinimumInfo =
    Boolean(targetRole.trim()) ||
    skills.some((s) => s.trim().length > 0) ||
    Boolean(cvText.trim()) ||
    Boolean(uploadedDoc);

  async function handleConfirmAll() {
    setErrorMsg(null);
    if (!hasMinimumInfo) {
      setSelectedRowId("core-targetRole");
      setEditingRowId("core-targetRole");
      setErrorMsg(
        "Enter your target role or add at least one skill (or upload a CV) before continuing."
      );
      return;
    }
    setSaving(true);
    try {
      // 1. Confirm / edit / reject extracted document evidences
      const pendingEvidences = evidences.filter(
        (ev) => ev.status === "document_extracted"
      );
      await Promise.allSettled(
        pendingEvidences.map((ev) => {
          const edited = evidenceEdits[ev.id];
          if (edited !== undefined && edited.trim() === "") {
            return apiFetch(`/api/profile/evidence/${encodeURIComponent(ev.id)}`, {
              method: "PATCH",
              body: JSON.stringify({ action: "reject" }),
            });
          }
          if (edited !== undefined && edited !== formatEvidenceValue(ev.value)) {
            return apiFetch(`/api/profile/evidence/${encodeURIComponent(ev.id)}`, {
              method: "PATCH",
              body: JSON.stringify({
                action: "edit_and_confirm",
                editedValue: edited.trim(),
              }),
            });
          }
          return apiFetch(`/api/profile/evidence/${encodeURIComponent(ev.id)}`, {
            method: "PATCH",
            body: JSON.stringify({ action: "confirm" }),
          });
        })
      );

      // 2. Save core profile fields
      const parsedYear = Number.parseInt(graduationYear, 10);
      await apiFetch<{ profile: CandidateProfileDto }>("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          name: name.trim() || profile.name,
          targetRole: targetRole.trim(),
          location: location.trim(),
          graduationYear: Number.isInteger(parsedYear) ? parsedYear : 2027,
          educationLevel: educationLevel.trim() || "Undergraduate",
          skills: skills.map((s) => s.trim()).filter(Boolean),
          githubUrl: profile.githubUrl ?? null,
          linkedinUrl: profile.linkedinUrl ?? null,
          cvFileName: uploadedDoc?.fileName ?? profile.cvFileName ?? null,
          cvText,
          experienceYears: profile.experienceYears ?? null,
          workAuthorizations: profile.workAuthorizations ?? [],
          languages: profile.languages ?? [],
          certifications: profile.certifications ?? [],
        }),
      });

      router.refresh();
      onComplete();
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not confirm your record. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  const sections: Array<RecordRow["section"]> = [
    "IDENTITY",
    "EDUCATION",
    "SKILLS",
    "EXPERIENCE",
  ];

  return (
    <div
      className="min-h-[100dvh] flex flex-col justify-center bg-[var(--canvas)] text-[var(--ink)] px-4 sm:px-8 py-8"
      style={{
        backgroundImage:
          "linear-gradient(to right, rgba(28, 25, 23, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(28, 25, 23, 0.045) 1px, transparent 1px)",
        backgroundSize: "32px 32px",
      }}
    >
      {/* Centered Workspace: Left CV card alone first -> Side-by-Side + Confirm Bar once revealed */}
      <div
        className={
          recordRevealed
            ? "w-full max-w-5xl mx-auto space-y-4"
            : "w-full max-w-[420px] mx-auto space-y-4"
        }
      >
        <div
          className={
            recordRevealed
              ? "grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)] items-stretch"
              : "grid grid-cols-1"
          }
        >
          {/* LEFT CARD: Add your record (defines exact row height, zero empty space) */}
          <aside className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-[var(--shadow-card)]">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onBackToIntro}
                className="text-xs font-medium text-[var(--accent)] hover:underline rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                ← Back to intro
              </button>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Step 2 of 2
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="font-serif-display text-3xl leading-tight tracking-tight text-[var(--ink)]">
                Add your record
              </h1>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                A CV fills in most of it. Read the fields, change anything that is wrong, then confirm once at the end.
              </p>
            </div>

            {/* 3-Tab Switcher: Upload CV | Paste text | Type it */}
            <div
              role="tablist"
              aria-label="Record input method"
              className="grid grid-cols-3 gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] p-1 text-xs"
            >
              {[
                { id: "cv" as const, label: "Upload CV" },
                { id: "paste" as const, label: "Paste text" },
                { id: "manual" as const, label: "Type it" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === t.id}
                  onClick={() => {
                    setMode(t.id);
                    if (t.id === "manual") setRecordRevealed(true);
                  }}
                  className={`min-h-[52px] rounded-[8px] flex flex-col items-center justify-center gap-1 font-medium transition-colors ${
                    mode === t.id
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--status-matched-border)] font-semibold"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  {t.id === "cv" ? (
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 15V3" />
                      <path d="m7 8 5-5 5 5" />
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    </svg>
                  ) : t.id === "paste" ? (
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="8" y="2" width="8" height="4" rx="1" />
                      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                    </svg>
                  ) : (
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                  )}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            {mode === "cv" ? (
              <div className="space-y-4">
                <label className="block rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--canvas)] p-5 text-center cursor-pointer hover:border-[var(--accent)] transition-colors space-y-2">
                  <input
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={(e) => void handleFileSelect(e)}
                    disabled={docStream.isStreaming}
                    className="sr-only"
                  />
                  <span className="block text-xs font-semibold text-[var(--ink)]">
                    {docStream.isStreaming
                      ? "Reading your CV..."
                      : "Drop your CV here"}
                  </span>
                  <span className="block font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    PDF or DOCX · up to 10 MB
                  </span>
                  <span className="inline-flex min-h-[36px] items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--ink)]">
                    {docStream.isStreaming ? "Extracting..." : "Choose a file"}
                  </span>
                </label>

                <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
                  Stored privately for your account. Never shared, never used to fill anything you have not confirmed.
                </p>

                {uploadedDoc ? (
                  <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--ink)]">
                        {uploadedDoc.fileName}
                      </p>
                      <p className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                        {uploadedDoc.pageCount} {uploadedDoc.pageCount === 1 ? "page" : "pages"} · {filledRowsCount} fields read
                      </p>
                    </div>
                    <label className="cursor-pointer text-xs font-semibold text-[var(--accent)] hover:underline shrink-0">
                      Replace
                      <input
                        type="file"
                        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        onChange={(e) => void handleFileSelect(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                ) : null}

                {docStream.isStreaming ? (
                  <div className="rounded-[10px] border border-[var(--status-matched-border)] bg-[var(--accent-soft)]/55 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2 w-2 rounded-full bg-[var(--accent)] motion-safe:animate-pulse shrink-0" />
                      <span className="truncate text-xs font-semibold text-[var(--ink)]">
                        {selectedFileName || "Reading CV..."}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--accent)] shrink-0">
                      Scanning
                    </span>
                  </div>
                ) : null}
              </div>
            ) : mode === "paste" ? (
              <div className="space-y-3">
                <label
                  htmlFor="record-paste-cv"
                  className="block text-xs font-medium text-[var(--ink)]"
                >
                  Paste your CV or bio text
                </label>
                <textarea
                  id="record-paste-cv"
                  rows={8}
                  value={cvText}
                  onChange={(e) => setCvText(e.target.value)}
                  placeholder="Paste your education, skills, and project experience..."
                  className={UI_TEXTAREA_CLASS}
                />
                {!recordRevealed ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!cvText.trim()}
                    onClick={() => setRecordRevealed(true)}
                    className="w-full min-h-[38px]"
                  >
                    Open live profile →
                  </Button>
                ) : null}
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium mb-1">Full name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={UI_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Target role</label>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Data analyst"
                    className={UI_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Addis Ababa, Ethiopia"
                    className={UI_INPUT_CLASS}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Level</label>
                    <select
                      value={educationLevel}
                      onChange={(e) => setEducationLevel(e.target.value)}
                      className={UI_SELECT_CLASS}
                    >
                      <option value="Undergraduate">Undergraduate</option>
                      <option value="Graduate">Graduate</option>
                      <option value="Recent Graduate">Recent Graduate</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Graduating</label>
                    <input
                      type="number"
                      value={graduationYear}
                      onChange={(e) => setGraduationYear(e.target.value)}
                      className={UI_INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Selected Field Evidence Quote Card (shown once record is revealed) */}
            {recordRevealed && selectedRow ? (
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    {selectedRow.fieldLabel} · ACTIVE
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--ink)] truncate">
                    {selectedRow.snippet}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--status-matched-border)] bg-[var(--surface)] text-[var(--accent)]"
                >
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round">
                    <path d="m5 12 5 5L20 7" />
                  </svg>
                </span>
              </div>
            ) : null}
          </div>
        </aside>

        {/* RIGHT MAIN SHEET: Comes into life side-by-side after CV upload / paste / Type it */}
        {recordRevealed ? (
        <main className="relative min-w-0 oh-studio-reveal-pulse">
          <div className="lg:absolute lg:inset-0 flex flex-col gap-4">
            {errorMsg || docStream.error?.message ? (
              <InlineStatus
                variant="error"
                message={errorMsg || docStream.error?.message || ""}
              />
            ) : null}

            <div className="flex-1 min-h-0 rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] overflow-hidden shadow-[var(--shadow-overlay)] flex flex-col">
              {/* Record Header */}
              <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[var(--ink)] flex items-center gap-2">
                    <span>
                      {docStream.isStreaming
                        ? selectedFileName || "Reading your CV"
                        : name.trim() || "Your record"}
                    </span>
                    {docStream.isStreaming ? (
                      <span
                        aria-hidden="true"
                        className="inline-block w-1.5 h-4 bg-[var(--accent)] live-caret"
                      />
                    ) : null}
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {docStream.isStreaming
                      ? "Agent is extracting structured fields and page citations from your document."
                      : "Scroll inside this card to review all sections. Click EDIT on any row to change it."}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!docStream.isStreaming ? (
                    <span className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--status-matched-fg)]">
                      SCROLLABLE
                    </span>
                  ) : null}
                  <span
                    className={`rounded-[6px] border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                      docStream.isStreaming
                        ? "border-[var(--status-matched-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {docStream.isStreaming
                      ? "AGENT READING..."
                      : `${filledRowsCount} FIELDS READ`}
                  </span>
                </div>
              </div>

              {/* Body: Live Interactive Scanner while streaming, or Sectioned Ledger when ready */}
              {docStream.isStreaming ? (
                <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-6 bg-[var(--canvas)]/45">
                  <div className="grid gap-5 md:grid-cols-[170px_minmax(0,1fr)] items-start">
                    {/* Miniature Animated Document Specimen */}
                    <div className="relative mx-auto w-full max-w-[170px] rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-card)] overflow-hidden">
                      <div className="flex items-center justify-between gap-1.5 pb-2.5 mb-2.5 border-b border-[var(--border)]">
                        <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                          PDF / DOCX
                        </span>
                        <span className="h-2 w-2 rounded-full bg-[var(--accent)] motion-safe:animate-pulse" />
                      </div>
                      <div className="space-y-2" aria-hidden="true">
                        <div className="h-2.5 w-3/4 rounded bg-[var(--surface-subtle)]" />
                        <div className="h-1.5 w-1/2 rounded bg-[var(--surface-muted)]" />
                        <div className="pt-1.5 space-y-1.5">
                          <div className="h-1.5 w-full rounded bg-[var(--surface-muted)]" />
                          <div className="h-1.5 w-11/12 rounded bg-[var(--surface-muted)]" />
                          <div className="h-1.5 w-4/5 rounded bg-[var(--surface-muted)]" />
                        </div>
                        <div className="pt-1.5 flex flex-wrap gap-1">
                          <span className="h-3 w-10 rounded-[4px] bg-[var(--accent-soft)] border border-[var(--status-matched-border)]" />
                          <span className="h-3 w-12 rounded-[4px] bg-[var(--accent-soft)] border border-[var(--status-matched-border)]" />
                          <span className="h-3 w-8 rounded-[4px] bg-[var(--surface-muted)]" />
                        </div>
                        <div className="pt-1.5 space-y-1.5">
                          <div className="h-1.5 w-full rounded bg-[var(--surface-muted)]" />
                          <div className="h-1.5 w-5/6 rounded bg-[var(--surface-muted)]" />
                        </div>
                      </div>
                      {/* Sweeping laser scan bar */}
                      <div
                        aria-hidden="true"
                        className="oh-scan-line pointer-events-none absolute inset-x-0 top-3 bottom-3"
                      >
                        <div className="h-0.5 w-full bg-[var(--accent)] shadow-[0_0_12px_2px_var(--marker-sweep)]" />
                      </div>
                    </div>

                    {/* Live Agent Steps Timeline */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                          Agent Processing Steps
                        </span>
                        <span className="font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                          {docStream.steps.filter((s) => s.status === "done").length}/
                          {Math.max(docStream.steps.length, 1)} done
                        </span>
                      </div>

                      <ol className="space-y-2" aria-label="CV extraction steps">
                        {(docStream.steps.length > 0
                          ? docStream.steps
                          : [
                              {
                                id: "init",
                                label: "Uploading and inspecting document pages",
                                status: "running" as const,
                              },
                            ]
                        ).map((step, idx) => {
                          const isRunning = step.status === "running";
                          const isDone = step.status === "done";
                          const isErr = step.status === "error";
                          return (
                            <li
                              key={step.id}
                              className={`rounded-[10px] border px-3.5 py-2.5 transition-colors ${
                                isRunning
                                  ? "border-[var(--status-matched-border)] bg-[var(--surface)]"
                                  : isDone
                                    ? "border-[var(--border)] bg-[var(--surface)]/80"
                                    : isErr
                                      ? "border-[var(--status-missing-border)] bg-[var(--status-missing-bg)]"
                                      : "border-[var(--border)] bg-[var(--surface-muted)]/60"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {isRunning ? (
                                    <span
                                      aria-hidden="true"
                                      className="h-4 w-4 shrink-0 rounded-full border-2 border-[var(--status-matched-border)] border-t-[var(--accent)] animate-spin"
                                    />
                                  ) : isDone ? (
                                    <span
                                      aria-hidden="true"
                                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--status-matched-bg)] border border-[var(--status-matched-border)] text-[10px] font-bold text-[var(--status-matched-fg)]"
                                    >
                                      ✓
                                    </span>
                                  ) : (
                                    <span
                                      aria-hidden="true"
                                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--status-missing-bg)] border border-[var(--status-missing-border)] text-[10px] font-bold text-[var(--status-missing-fg)]"
                                    >
                                      !
                                    </span>
                                  )}
                                  <span
                                    className={`text-xs truncate ${
                                      isRunning
                                        ? "font-semibold text-[var(--ink)]"
                                        : "font-medium text-[var(--ink-secondary)]"
                                    }`}
                                  >
                                    {step.label}
                                  </span>
                                </div>
                                <span className="font-mono text-[10px] text-[var(--ink-muted)] tabular-nums shrink-0">
                                  {"durationMs" in step && step.durationMs
                                    ? `${(step.durationMs / 1000).toFixed(1)}s`
                                    : isRunning
                                      ? `Step ${idx + 1}`
                                      : "Done"}
                                </span>
                              </div>
                              {"detail" in step && step.detail ? (
                                <p className="mt-1 pl-6 text-[11px] text-[var(--ink-muted)] leading-snug">
                                  {step.detail}
                                </p>
                              ) : null}
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  </div>

                  {/* Sections Being Unlocked Preview */}
                  <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5">
                    <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                      Building verified record sections
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {["Identity", "Education", "Skills", "Experience", "Projects"].map(
                        (sec, i) => {
                          const lit = docStream.steps.length > i;
                          return (
                            <span
                              key={sec}
                              className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] transition-colors ${
                                lit
                                  ? "border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] text-[var(--status-matched-fg)]"
                                  : "border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)]"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  lit
                                    ? "bg-[var(--accent)]"
                                    : "bg-[var(--border-strong)]"
                                }`}
                              />
                              {sec}
                            </span>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>
              ) : (
              /* Scrollable Sectioned Ledger */
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--border)]">
                {sections.map((sectionName) => {
                  const sectionRows = rows.filter(
                    (r) => r.section === sectionName
                  );
                  if (sectionRows.length === 0 && sectionName !== "SKILLS") {
                    return null;
                  }
                  if (sectionName === "SKILLS") {
                    return (
                      <div key={sectionName} className="px-5 sm:px-6 py-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                            SKILLS
                          </span>
                          <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
                            {skills.length}
                          </span>
                        </div>

                        {skills.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {skills.map((sk) => (
                              <button
                                key={sk}
                                type="button"
                                onClick={() =>
                                  setSkills((prev) =>
                                    prev.filter((item) => item !== sk)
                                  )
                                }
                                title="Click to remove"
                                aria-label={`Remove ${sk}`}
                                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2.5 py-1 text-xs font-medium text-[var(--status-matched-fg)] hover:border-[var(--status-missing-border)] hover:bg-[var(--status-missing-bg)] hover:text-[var(--status-missing-fg)] transition-colors"
                              >
                                <span>{sk}</span>
                                <span aria-hidden="true" className="text-[11px] opacity-70">
                                  ×
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs italic text-[var(--ink-muted)]">
                            No skills extracted yet. Add skills below or upload a CV.
                          </p>
                        )}

                        <div className="pt-1 flex items-center gap-2">
                          <input
                            type="text"
                            value={newSkillInput}
                            onChange={(e) => setNewSkillInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addSkill();
                              }
                            }}
                            placeholder="+ Add another skill (e.g. Python, SQL)..."
                            className="flex-1 bg-transparent border-b border-[var(--border)] focus:border-[var(--accent)] py-1 text-xs text-[var(--ink)] focus:outline-none"
                          />
                          {newSkillInput.trim() ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={addSkill}
                            >
                              Add
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={sectionName} className="px-5 sm:px-6 py-4 space-y-1">
                      <div className="flex items-center justify-between pb-1.5">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                          {sectionName}
                        </span>
                        <span className="tabular-mono text-[11px] text-[var(--ink-muted)]">
                          {sectionRows.length}
                        </span>
                      </div>

                      <div className="divide-y divide-[var(--border)]">
                        {sectionRows.map((row) => {
                          const isSelected = selectedRow?.id === row.id;
                          const isEditing = editingRowId === row.id;
                          return (
                            <div
                              key={row.id}
                              onClick={() => {
                                setSelectedRowId(row.id);
                                setEditingRowId(row.id);
                              }}
                              className={`grid grid-cols-[110px_minmax(0,1fr)_auto] sm:grid-cols-[140px_minmax(0,1fr)_auto] items-center gap-3 py-2.5 px-2 -mx-2 rounded-[6px] cursor-pointer transition-colors ${
                                isSelected
                                  ? "bg-[var(--surface-muted)]"
                                  : "hover:bg-[var(--canvas)]"
                              }`}
                            >
                              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)] truncate">
                                {row.fieldLabel}
                              </span>

                              <div className="min-w-0">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    autoFocus
                                    value={row.value}
                                    onChange={(e) =>
                                      updateRowValue(row, e.target.value)
                                    }
                                    onBlur={() => setEditingRowId(null)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        setEditingRowId(null);
                                      }
                                    }}
                                    placeholder={`Enter ${row.fieldLabel.toLowerCase()}...`}
                                    className="w-full bg-transparent border-b-2 border-[var(--accent)] py-0.5 text-sm text-[var(--ink)] focus:outline-none"
                                  />
                                ) : (
                                  <span
                                    className={`block truncate text-sm ${
                                      row.value.trim()
                                        ? "text-[var(--ink)] font-medium"
                                        : "text-[var(--ink-muted)] italic"
                                    }`}
                                  >
                                    {row.value.trim() ||
                                      `Click to add ${row.fieldLabel.toLowerCase()}`}
                                  </span>
                                )}
                              </div>

                              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)] shrink-0">
                                {isSelected ? "EDIT" : row.pageLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>

            {/* Right-aligned Confirm Bar directly under extracted record */}
            <footer className="shrink-0 pt-1 flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                {docStream.isStreaming
                  ? "Extracting fields — confirm unlocks when scanning finishes"
                  : hasMinimumInfo
                    ? "Clear a field to leave it out · Edits save on confirm"
                    : "Required: add a target role, skill, or CV to search jobs"}
              </span>
              <Button
                variant="primary"
                size="md"
                disabled={saving || docStream.isStreaming}
                onClick={() => void handleConfirmAll()}
                className="min-h-[44px] sm:min-h-[40px] ml-auto"
              >
                {saving
                  ? "Confirming..."
                  : `Confirm all ${filledRowsCount} fields →`}
              </Button>
            </footer>
          </div>
        </main>
        ) : null}
      </div>
      </div>
    </div>
  );
}
