"use client";

import {
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import type {
  ProfileFieldMetadata,
  WorkAuthType,
  WorkAuthorizationRecord,
} from "@/lib/types/ai";

const EDUCATION_LEVELS = [
  "Undergraduate",
  "Master's",
  "Graduate",
  "PhD",
  "Bootcamp / Self-Taught",
];

const WORK_AUTH_LABELS: Record<WorkAuthType, string> = {
  citizen_or_pr: "Citizen / Permanent Resident",
  work_permit: "Work Permit / Unrestricted EAD",
  student_visa_work: "Student Visa Work Authorization (CPT/OPT)",
  remote_contractor: "Remote International Contractor",
  needs_sponsorship: "Requires Visa Sponsorship",
  unknown: "Unsure / Needs Confirmation",
};

function FieldFreshnessTag({
  meta,
}: {
  meta?: ProfileFieldMetadata;
}) {
  if (!meta) {
    return (
      <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
        Unrecorded
      </span>
    );
  }
  const dateLabel = (
    meta.verified_at ||
    meta.confirmed_at ||
    meta.updated_at ||
    ""
  ).slice(0, 10) || "unknown";

  if (meta.verification_status === "verified" && meta.verified_at) {
    return (
      <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
        Independently Verified ({dateLabel})
      </span>
    );
  }
  if (meta.verification_status === "user_confirmed") {
    return (
      <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800">
        Student-Confirmed ({dateLabel})
      </span>
    );
  }
  if (meta.verification_status === "document_extracted") {
    return (
      <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
        Extracted — Needs Review ({dateLabel})
      </span>
    );
  }
  return (
    <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
      Self-reported ({dateLabel})
    </span>
  );
}

export function ProfileForm({
  initialProfile,
}: {
  initialProfile: CandidateProfileDto;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialProfile.name);
  const [targetRole, setTargetRole] = useState(initialProfile.targetRole);
  const [location, setLocation] = useState(initialProfile.location ?? "");
  const [graduationYear, setGraduationYear] = useState(
    String(initialProfile.graduationYear)
  );
  const [educationLevel, setEducationLevel] = useState(
    initialProfile.educationLevel || "Undergraduate"
  );
  const [skills, setSkills] = useState<string[]>(initialProfile.skills);
  const [skillInput, setSkillInput] = useState("");
  const [githubUrl, setGithubUrl] = useState(initialProfile.githubUrl ?? "");
  const [linkedinUrl, setLinkedinUrl] = useState(
    initialProfile.linkedinUrl ?? ""
  );
  const [cvFileName, setCvFileName] = useState(
    initialProfile.cvFileName ?? ""
  );
  const [cvText, setCvText] = useState(initialProfile.cvText ?? "");
  const [cvUploadNote, setCvUploadNote] = useState<string | null>(null);
  const [experienceYears, setExperienceYears] = useState(
    initialProfile.experienceYears !== null &&
      initialProfile.experienceYears !== undefined
      ? String(initialProfile.experienceYears)
      : ""
  );
  const [languagesText, setLanguagesText] = useState(
    initialProfile.languages.join(", ")
  );
  const [certificationsText, setCertificationsText] = useState(
    initialProfile.certifications.join(", ")
  );
  const [workAuthorizations, setWorkAuthorizations] = useState<
    WorkAuthorizationRecord[]
  >(initialProfile.workAuthorizations ?? []);
  const [newAuthRegion, setNewAuthRegion] = useState("");
  const [newAuthType, setNewAuthType] = useState<WorkAuthType>("citizen_or_pr");
  const [newAuthSponsor, setNewAuthSponsor] = useState(false);
  const [fieldMetadata, setFieldMetadata] = useState<
    Record<string, ProfileFieldMetadata>
  >(initialProfile.fieldMetadata ?? {});

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function addSkillTokens(raw: string) {
    const tokens = raw
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (tokens.length === 0) {
      return;
    }
    setSkills((prev) => {
      const seen = new Set(prev.map((item) => item.toLowerCase()));
      const next = [...prev];
      for (const token of tokens) {
        if (!seen.has(token.toLowerCase())) {
          seen.add(token.toLowerCase());
          next.push(token);
        }
      }
      return next;
    });
    setSkillInput("");
  }

  function handleSkillKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addSkillTokens(skillInput);
    }
  }

  function removeSkill(target: string) {
    setSkills((prev) => prev.filter((item) => item !== target));
  }

  function addWorkAuthorization() {
    const region = newAuthRegion.trim();
    if (!region) {
      return;
    }
    setWorkAuthorizations((prev) => [
      ...prev,
      {
        region,
        authorization_type: newAuthType,
        requires_sponsorship: newAuthSponsor,
        verification_status: "user_provided",
        updated_at: new Date().toISOString(),
      },
    ]);
    setNewAuthRegion("");
    setNewAuthSponsor(false);
  }

  function removeWorkAuthorization(index: number) {
    setWorkAuthorizations((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleCvFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setCvFileName(file.name);
    setCvUploadNote(null);

    const isPlainText =
      file.type.startsWith("text/") ||
      file.name.toLowerCase().endsWith(".txt") ||
      file.name.toLowerCase().endsWith(".md");

    if (isPlainText) {
      const content = await file.text();
      setCvText(content.slice(0, 12000));
      setCvUploadNote(`Loaded text from ${file.name}. Click Save Profile to store it.`);
    } else {
      setCvUploadNote(
        `Attached filename "${file.name}". For PDF/DOCX files, also paste your key CV bullets in the text box below so the AI only cites real experience.`
      );
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const parsedYear = Number.parseInt(graduationYear, 10);
    if (!Number.isInteger(parsedYear)) {
      setError("Graduation year must be a valid integer.");
      return;
    }

    const pendingSkills = skillInput.trim()
      ? [
        ...skills,
        ...skillInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      ]
      : skills;

    setSaving(true);
    try {
      const parsedExp =
        experienceYears.trim() === ""
          ? null
          : Number.parseFloat(experienceYears);
      if (
        parsedExp !== null &&
        (Number.isNaN(parsedExp) || parsedExp < 0 || parsedExp > 60)
      ) {
        setError("Years of experience must be between 0 and 60.");
        setSaving(false);
        return;
      }

      const parsedLanguages = languagesText
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      const parsedCertifications = certificationsText
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const data = await apiFetch<{ profile: CandidateProfileDto }>(
        "/api/profile",
        {
          method: "PUT",
          body: JSON.stringify({
            name,
            targetRole,
            location,
            graduationYear: parsedYear,
            educationLevel,
            skills: pendingSkills,
            githubUrl: githubUrl.trim() || null,
            linkedinUrl: linkedinUrl.trim() || null,
            cvFileName: cvFileName.trim() || null,
            cvText,
            experienceYears: parsedExp,
            workAuthorizations,
            languages: parsedLanguages,
            certifications: parsedCertifications,
          }),
        }
      );
      setSkills(data.profile.skills);
      setSkillInput("");
      setLocation(data.profile.location ?? "");
      setGithubUrl(data.profile.githubUrl ?? "");
      setLinkedinUrl(data.profile.linkedinUrl ?? "");
      setCvFileName(data.profile.cvFileName ?? "");
      setCvText(data.profile.cvText ?? "");
      setExperienceYears(
        data.profile.experienceYears !== null &&
          data.profile.experienceYears !== undefined
          ? String(data.profile.experienceYears)
          : ""
      );
      setWorkAuthorizations(data.profile.workAuthorizations ?? []);
      setLanguagesText((data.profile.languages ?? []).join(", "));
      setCertificationsText((data.profile.certifications ?? []).join(", "));
      setFieldMetadata(data.profile.fieldMetadata ?? {});
      setSuccess(
        "Profile saved with per-field timestamps. Eligibility, discovery, and Application Prep will use your updated details immediately."
      );
      router.refresh();
    } catch (err) {
      if (err instanceof BrowserApiError) {
        setError(err.message);
      } else {
        setError("Failed to update profile.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6"
    >
      <div>
        <h1 className="text-xl font-semibold text-slate-900">
          Candidate Profile
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Used by the live job collector, eligibility checker, Application Prep
          Agent, and AI career chat.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {success}
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="profile-name"
            className="block text-sm font-medium text-slate-700"
          >
            Full Name
          </label>
          <input
            id="profile-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="profile-role"
            className="block text-sm font-medium text-slate-700"
          >
            Target Role
          </label>
          <input
            id="profile-role"
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g. Backend Engineering Intern, Full Stack Developer"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="profile-grad"
            className="block text-sm font-medium text-slate-700"
          >
            Graduation Year
            <FieldFreshnessTag meta={fieldMetadata.graduation_year} />
          </label>
          <input
            id="profile-grad"
            type="number"
            min={1990}
            max={2040}
            required
            value={graduationYear}
            onChange={(e) => setGraduationYear(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="profile-edu"
            className="block text-sm font-medium text-slate-700"
          >
            Education Level
          </label>
          <select
            id="profile-edu"
            value={educationLevel}
            onChange={(e) => setEducationLevel(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          >
            {EDUCATION_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="profile-github"
            className="block text-sm font-medium text-slate-700"
          >
            GitHub Profile URL
          </label>
          <input
            id="profile-github"
            type="url"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            placeholder="https://github.com/your-username"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="profile-linkedin"
            className="block text-sm font-medium text-slate-700"
          >
            LinkedIn Profile URL
          </label>
          <input
            id="profile-linkedin"
            type="url"
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            placeholder="https://linkedin.com/in/your-profile"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="profile-location"
            className="block text-sm font-medium text-slate-700"
          >
            Location (City, Country)
            <FieldFreshnessTag meta={fieldMetadata.location} />
          </label>
          <input
            id="profile-location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Addis Ababa, Ethiopia"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="profile-exp-years"
            className="block text-sm font-medium text-slate-700"
          >
            Years of Relevant Experience
            <FieldFreshnessTag meta={fieldMetadata.experience_years} />
          </label>
          <input
            id="profile-exp-years"
            type="number"
            step="0.5"
            min={0}
            max={60}
            value={experienceYears}
            onChange={(e) => setExperienceYears(e.target.value)}
            placeholder="e.g. 1.5 (leave blank if unsure)"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="profile-languages"
            className="block text-sm font-medium text-slate-700"
          >
            Languages (comma-separated)
            <FieldFreshnessTag meta={fieldMetadata.languages} />
          </label>
          <input
            id="profile-languages"
            type="text"
            value={languagesText}
            onChange={(e) => setLanguagesText(e.target.value)}
            placeholder="e.g. English, Amharic, French"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="profile-certifications"
            className="block text-sm font-medium text-slate-700"
          >
            Certifications &amp; Licenses (comma-separated)
            <FieldFreshnessTag meta={fieldMetadata.certifications} />
          </label>
          <input
            id="profile-certifications"
            type="text"
            value={certificationsText}
            onChange={(e) => setCertificationsText(e.target.value)}
            placeholder="e.g. AWS Cloud Practitioner, RN License"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Work Authorizations (Optional &amp; Private)
              <FieldFreshnessTag meta={fieldMetadata.work_authorizations} />
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            OpportunityHub never infers citizenship, visa status, or work
            authorization from your location. Add explicit work-authorization
            regions here only if you want automatic checks on restricted roles.
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-4 items-end">
          <div>
            <label
              htmlFor="auth-region"
              className="block text-xs font-medium text-slate-700"
            >
              Country / Region
            </label>
            <input
              id="auth-region"
              type="text"
              value={newAuthRegion}
              onChange={(e) => setNewAuthRegion(e.target.value)}
              placeholder="e.g. United States, EU"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="auth-type"
              className="block text-xs font-medium text-slate-700"
            >
              Authorization Type
            </label>
            <select
              id="auth-type"
              value={newAuthType}
              onChange={(e) => setNewAuthType(e.target.value as WorkAuthType)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              {Object.entries(WORK_AUTH_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={newAuthSponsor}
                onChange={(e) => setNewAuthSponsor(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Needs sponsor
            </label>
            <button
              type="button"
              onClick={addWorkAuthorization}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Add
            </button>
          </div>
        </div>

        {workAuthorizations.length > 0 ? (
          <div className="space-y-1.5">
            {workAuthorizations.map((auth, idx) => (
              <div
                key={`${auth.region}-${auth.authorization_type}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">
                    {auth.region}
                  </span>
                  <span className="text-slate-600">
                    {WORK_AUTH_LABELS[auth.authorization_type]}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      auth.requires_sponsorship
                        ? "bg-amber-50 text-amber-800"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {auth.requires_sponsorship
                      ? "Requires sponsorship"
                      : "No sponsorship needed"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeWorkAuthorization(idx)}
                  className="text-rose-600 hover:text-rose-800 font-medium"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            No work authorizations declared yet.
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="profile-skill"
          className="block text-sm font-medium text-slate-700"
        >
          Skills &amp; Tools
          <FieldFreshnessTag meta={fieldMetadata.skills} />
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="profile-skill"
            type="text"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={handleSkillKeyDown}
            placeholder="Type a skill and press Enter (e.g. Python, TypeScript, Figma)"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => addSkillTokens(skillInput)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Add
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {skills.length === 0 ? (
            <span className="text-xs text-slate-500">No skills added yet.</span>
          ) : (
            skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700"
              >
                {skill}
                <button
                  type="button"
                  onClick={() => removeSkill(skill)}
                  aria-label={`Remove ${skill}`}
                  className="text-indigo-500 hover:text-indigo-900"
                >
                  x
                </button>
              </span>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <label
              htmlFor="profile-cv-file"
              className="block text-sm font-medium text-slate-800"
            >
              CV / Resume Upload &amp; Project Highlights
            </label>
            <p className="text-xs text-slate-600">
              Used by Application Prep to cite your real projects instead of
              inventing experience.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <span>{cvFileName ? `Replace (${cvFileName})` : "Upload CV (.txt/.md/.pdf)"}</span>
            <input
              id="profile-cv-file"
              type="file"
              accept=".txt,.md,.pdf,.doc,.docx"
              onChange={(e) => void handleCvFileChange(e)}
              className="sr-only"
            />
          </label>
        </div>

        {cvUploadNote ? (
          <p className="text-xs text-indigo-700">{cvUploadNote}</p>
        ) : null}

        <textarea
          id="profile-cv-text"
          rows={5}
          value={cvText}
          onChange={(e) => setCvText(e.target.value)}
          placeholder="Paste key CV bullets, capstone projects, coursework, or experience highlights here..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {initialProfile.educationRecords.length > 0 ||
      initialProfile.experienceRecords.length > 0 ||
      initialProfile.projectRecords.length > 0 ||
      initialProfile.achievements.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Confirmed Structured Records
            </h2>
            <p className="text-xs text-slate-600">
              Confirmed from your uploaded documents. Work/internship roles count toward formal experience duration; projects remain clearly separated.
            </p>
          </div>

          {initialProfile.educationRecords.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">Education</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {initialProfile.educationRecords.map((edu, i) => (
                  <div
                    key={`edu-rec-${i}`}
                    className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                  >
                    <p className="font-semibold text-slate-900">
                      {[edu.degree, edu.field_of_study].filter(Boolean).join(" in ") || edu.institution}
                    </p>
                    <p className="text-slate-600">{edu.institution}</p>
                    {edu.graduation_year ? (
                      <p className="text-[11px] text-slate-500">
                        Class of {edu.graduation_year}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {initialProfile.experienceRecords.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                Work Experience &amp; Internships
              </p>
              <div className="space-y-2">
                {initialProfile.experienceRecords.map((exp, i) => (
                  <div
                    key={`exp-rec-${i}`}
                    className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {exp.role} &mdash; {exp.organization}
                      </span>
                      <span className="rounded bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-800">
                        {exp.experience_type}
                        {typeof exp.duration_months === "number"
                          ? ` · ${exp.duration_months} mo`
                          : ""}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {exp.start_date || "?"} &rarr;{" "}
                      {exp.is_current ? "Present" : exp.end_date || "?"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {initialProfile.projectRecords.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                Projects (Non-Employment Context)
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {initialProfile.projectRecords.map((proj, i) => (
                  <div
                    key={`proj-rec-${i}`}
                    className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1"
                  >
                    <p className="font-semibold text-slate-900">{proj.name}</p>
                    {proj.technologies.length > 0 ? (
                      <p className="text-[11px] text-slate-600">
                        Tech: {proj.technologies.join(", ")}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {initialProfile.achievements.length > 0 ? (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-700">Achievements</p>
              <ul className="list-disc pl-4 text-xs text-slate-700 space-y-0.5">
                {initialProfile.achievements.map((ach, i) => (
                  <li key={`ach-${i}`}>{ach}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </div>
    </form>
  );
}
