"use client";

import { useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type { CandidateProfileDto } from "@/lib/services/profile-service";

const EDUCATION_LEVELS = [
  "Undergraduate",
  "Master's",
  "Graduate",
  "PhD",
  "Bootcamp / Self-Taught",
];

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
      setSuccess(
        "Profile saved. AI discovery, eligibility, and Application Prep will use your skills, links, and CV immediately."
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
      </div>

      <div>
        <label
          htmlFor="profile-skill"
          className="block text-sm font-medium text-slate-700"
        >
          Skills &amp; Tools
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
