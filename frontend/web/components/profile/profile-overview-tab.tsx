"use client";

import { useState, type KeyboardEvent } from "react";
import type { ProfileFieldMetadata } from "@/lib/types/ai";
import { ProfileLinksAnalyzerPanel } from "@/components/profile/profile-links-analyzer-panel";
import {
  EDUCATION_LEVELS,
  SKILL_SUGGESTIONS,
  formatQuietUpdated,
} from "@/components/profile/profile-helpers";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  FormField,
  UI_INPUT_CLASS,
  UI_SELECT_CLASS,
} from "@/components/ui/form-field";
import { Section } from "@/components/ui/section";

export interface ProfileOverviewDraft {
  name: string;
  targetRole: string;
  location: string;
  graduationYear: string;
  educationLevel: string;
  experienceYears: string;
  skills: string[];
  githubUrl: string;
  linkedinUrl: string;
  languagesText: string;
  certificationsText: string;
}

export function ProfileOverviewTab({
  draft,
  fieldMetadata,
  onChange,
}: {
  draft: ProfileOverviewDraft;
  fieldMetadata: Record<string, ProfileFieldMetadata>;
  onChange: (patch: Partial<ProfileOverviewDraft>) => void;
}) {
  const [skillInput, setSkillInput] = useState("");

  function addSkills(raw: string) {
    const tokens = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    const seen = new Set(draft.skills.map((s) => s.toLowerCase()));
    const next = [...draft.skills];
    for (const token of tokens) {
      if (!seen.has(token.toLowerCase())) {
        seen.add(token.toLowerCase());
        next.push(token);
      }
    }
    onChange({ skills: next });
    setSkillInput("");
  }

  function handleSkillKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addSkills(skillInput);
    }
  }

  const unusedSuggestions = SKILL_SUGGESTIONS.filter(
    (s) => !draft.skills.some((existing) => existing.toLowerCase() === s.toLowerCase())
  ).slice(0, 5);

  return (
    <div className="space-y-5">
      <Section
        title="Basics & education"
        helperText="Used to verify role eligibility and populate application drafts."
      >
        <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Full name"
              htmlFor="profile-name"
              required
              trailingMeta={formatQuietUpdated(fieldMetadata.name)}
            >
              <input
                id="profile-name"
                type="text"
                suppressHydrationWarning
                required
                value={draft.name}
                onChange={(e) => onChange({ name: e.target.value })}
                className={UI_INPUT_CLASS}
              />
            </FormField>

            <FormField
              label="Target role"
              htmlFor="profile-role"
              trailingMeta={formatQuietUpdated(fieldMetadata.targetRole)}
            >
              <input
                id="profile-role"
                type="text"
                suppressHydrationWarning
                value={draft.targetRole}
                onChange={(e) => onChange({ targetRole: e.target.value })}
                placeholder="e.g. Software Engineering Intern"
                className={UI_INPUT_CLASS}
              />
            </FormField>

            <FormField
              label="Current city / country"
              htmlFor="profile-location"
              trailingMeta={formatQuietUpdated(fieldMetadata.location)}
            >
              <input
                id="profile-location"
                type="text"
                suppressHydrationWarning
                value={draft.location}
                onChange={(e) => onChange({ location: e.target.value })}
                placeholder="e.g. Addis Ababa, Ethiopia"
                className={UI_INPUT_CLASS}
              />
            </FormField>

            <FormField
              label="Graduation year"
              htmlFor="profile-grad-year"
              required
              trailingMeta={formatQuietUpdated(fieldMetadata.graduationYear)}
            >
              <input
                id="profile-grad-year"
                type="number"
                suppressHydrationWarning
                required
                min={2000}
                max={2040}
                value={draft.graduationYear}
                onChange={(e) => onChange({ graduationYear: e.target.value })}
                className={UI_INPUT_CLASS}
              />
            </FormField>

            <FormField
              label="Education level"
              htmlFor="profile-edu-level"
              trailingMeta={formatQuietUpdated(fieldMetadata.educationLevel)}
            >
              <select
                id="profile-edu-level"
                suppressHydrationWarning
                value={draft.educationLevel}
                onChange={(e) => onChange({ educationLevel: e.target.value })}
                className={UI_SELECT_CLASS}
              >
                {EDUCATION_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label="Formal work experience (years)"
              htmlFor="profile-exp-years"
              helperText="Paid jobs or internships only (leave blank if projects only)."
            >
              <input
                id="profile-exp-years"
                type="number"
                suppressHydrationWarning
                step="0.5"
                min="0"
                max="60"
                value={draft.experienceYears}
                onChange={(e) => onChange({ experienceYears: e.target.value })}
                placeholder="0"
                className={UI_INPUT_CLASS}
              />
            </FormField>
          </div>
        </Section>

      <Section
        title="Skills & portfolio links"
        helperText="Press Enter or comma to add skills. Add GitHub or LinkedIn so drafts include real links."
      >
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            <FormField label="Skills & tools" htmlFor="profile-skills-input">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="profile-skills-input"
                  type="text"
                  suppressHydrationWarning
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={handleSkillKeyDown}
                  placeholder="Type a skill and press Enter..."
                  className={`${UI_INPUT_CLASS} min-w-0 flex-1`}
                />
                <Button
                  variant="secondary"
                  className="min-h-[44px] sm:min-h-[36px] shrink-0"
                  onClick={() => addSkills(skillInput)}
                >
                  Add
                </Button>
              </div>
            </FormField>

            {draft.skills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {draft.skills.map((skill) => (
                  <Chip
                    key={skill}
                    label={skill}
                    onRemove={() =>
                      onChange({
                        skills: draft.skills.filter((s) => s !== skill),
                      })
                    }
                  />
                ))}
              </div>
            ) : null}

            {unusedSuggestions.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[var(--ink-muted)]">Suggestions:</span>
                {unusedSuggestions.map((s) => (
                  <Chip key={`sug-${s}`} label={`+ ${s}`} onClick={() => addSkills(s)} />
                ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-4">
            <FormField label="GitHub URL" htmlFor="profile-github">
              <input
                id="profile-github"
                type="url"
                suppressHydrationWarning
                value={draft.githubUrl}
                onChange={(e) => onChange({ githubUrl: e.target.value })}
                placeholder="https://github.com/username"
                className={UI_INPUT_CLASS}
              />
            </FormField>

            <FormField label="LinkedIn URL" htmlFor="profile-linkedin">
              <input
                id="profile-linkedin"
                type="url"
                suppressHydrationWarning
                value={draft.linkedinUrl}
                onChange={(e) => onChange({ linkedinUrl: e.target.value })}
                placeholder="https://linkedin.com/in/username"
                className={UI_INPUT_CLASS}
              />
            </FormField>

            <FormField label="Languages" htmlFor="profile-languages" helperText="Comma-separated, e.g. English (Fluent), Amharic (Native)">
              <input
                id="profile-languages"
                type="text"
                suppressHydrationWarning
                value={draft.languagesText}
                onChange={(e) => onChange({ languagesText: e.target.value })}
                className={UI_INPUT_CLASS}
              />
            </FormField>

            <FormField label="Certifications" htmlFor="profile-certs" helperText="Comma-separated">
              <input
                id="profile-certs"
                type="text"
                suppressHydrationWarning
                value={draft.certificationsText}
                onChange={(e) => onChange({ certificationsText: e.target.value })}
                className={UI_INPUT_CLASS}
              />
            </FormField>
          </div>
        </div>

        <ProfileLinksAnalyzerPanel
          githubUrl={draft.githubUrl}
          linkedinUrl={draft.linkedinUrl}
          currentSkills={draft.skills}
          onAddSkills={(incoming) => addSkills(incoming.join(", "))}
        />
      </Section>
    </div>
  );
}
