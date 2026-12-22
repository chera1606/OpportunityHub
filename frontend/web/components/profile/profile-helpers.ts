import type { ProfileFieldMetadata, WorkAuthType } from "@/lib/types/ai";
import type { VerificationStatus } from "@/lib/types/ai";
import type { StatusToken } from "@/components/ui/status-pill";

export const EDUCATION_LEVELS = [
  "Undergraduate",
  "Master's",
  "Graduate",
  "PhD",
  "Bootcamp / Self-Taught",
];

export const WORK_AUTH_LABELS: Record<WorkAuthType, string> = {
  citizen_or_pr: "Citizen / Permanent Resident",
  work_permit: "Work Permit / Unrestricted EAD",
  student_visa_work: "Student Visa Work Authorization (CPT/OPT)",
  remote_contractor: "Remote International Contractor",
  needs_sponsorship: "Requires Visa Sponsorship",
  unknown: "Unsure / Needs Confirmation",
};

export const CATEGORY_LABELS: Record<string, string> = {
  graduation_year: "Graduation year",
  education_level: "Education level",
  education: "Education history",
  target_role: "Target role",
  location: "Location",
  skill: "Skills",
  experience: "Work experience",
  project: "Projects (non-employment)",
  language: "Languages",
  certification: "Certifications",
  achievement: "Achievements",
};

export const SKILL_SUGGESTIONS = [
  "Python",
  "TypeScript",
  "FastAPI",
  "React",
  "PostgreSQL",
  "Docker",
  "Git",
  "SQL",
];

export function formatQuietUpdated(meta?: ProfileFieldMetadata): string | undefined {
  if (!meta) return undefined;
  const iso = meta.verified_at || meta.confirmed_at || meta.updated_at;
  if (!iso) return undefined;
  return `Updated ${iso.slice(0, 10)}`;
}

export function verificationStatusDisplay(status: VerificationStatus): {
  token: StatusToken;
  label: string;
} {
  switch (status) {
    case "verified":
      return { token: "OFFICIAL", label: "Source: Verified" };
    case "user_confirmed":
      return { token: "COMMUNITY", label: "Source: Confirmed" };
    case "document_extracted":
      return { token: "NEEDS_CONFIRMATION", label: "Source: Extracted" };
    case "rejected":
      return { token: "MISSING", label: "Rejected" };
    default:
      return { token: "COMMUNITY", label: "Source: Self-reported" };
  }
}

export function getEditableTextFromValue(category: string, val: unknown): string {
  if (!val || typeof val !== "object") {
    return typeof val === "string" || typeof val === "number" ? String(val) : "";
  }
  const obj = val as Record<string, unknown>;
  if (category === "graduation_year" && obj.graduationYear !== undefined) {
    return String(obj.graduationYear);
  }
  if (category === "education_level" && obj.educationLevel !== undefined) {
    return String(obj.educationLevel);
  }
  if (category === "target_role" && obj.targetRole !== undefined) {
    return String(obj.targetRole);
  }
  if (category === "location" && obj.location !== undefined) {
    return String(obj.location);
  }
  if ((category === "skill" || category === "certification") && obj.name !== undefined) {
    return String(obj.name);
  }
  if (category === "achievement" && obj.description !== undefined) {
    return String(obj.description);
  }
  if (category === "language" && obj.language !== undefined) {
    return String(obj.language);
  }
  if (category === "project" && obj.name !== undefined) {
    return String(obj.name);
  }
  if (category === "experience") {
    const role = typeof obj.role === "string" ? obj.role.trim() : "";
    const org = typeof obj.organization === "string" ? obj.organization.trim() : "";
    return [role, org].filter(Boolean).join(" @ ");
  }
  if (category === "education") {
    const deg = typeof obj.degree === "string" ? obj.degree.trim() : "";
    const inst = typeof obj.institution === "string" ? obj.institution.trim() : "";
    return [deg, inst].filter(Boolean).join(" — ");
  }
  return "";
}

export function buildEditedPayload(
  category: string,
  originalVal: unknown,
  draftText: string
): { editedValue: unknown; editedLabel?: string } {
  const trimmed = draftText.trim();
  const base =
    originalVal && typeof originalVal === "object"
      ? { ...(originalVal as Record<string, unknown>) }
      : {};

  switch (category) {
    case "graduation_year":
      return {
        editedValue: { graduationYear: Number.parseInt(trimmed, 10) },
        editedLabel: `Graduation Year: ${trimmed}`,
      };
    case "education_level":
      return {
        editedValue: { educationLevel: trimmed },
        editedLabel: `Education Level: ${trimmed}`,
      };
    case "target_role":
      return {
        editedValue: { targetRole: trimmed },
        editedLabel: `Target Role: ${trimmed}`,
      };
    case "location":
      return {
        editedValue: { location: trimmed },
        editedLabel: `Location: ${trimmed}`,
      };
    case "skill":
    case "certification":
      return { editedValue: { name: trimmed }, editedLabel: trimmed };
    case "achievement":
      return { editedValue: { description: trimmed }, editedLabel: trimmed };
    case "language":
      return {
        editedValue: { ...base, language: trimmed },
        editedLabel: base.proficiency
          ? `${trimmed} (${String(base.proficiency)})`
          : trimmed,
      };
    case "project":
      return {
        editedValue: { ...base, name: trimmed },
        editedLabel: trimmed,
      };
    case "experience": {
      const parts = trimmed.split(/\s+@\s+/);
      const role = (parts[0] || String(base.role ?? "")).trim();
      const organization = (parts.slice(1).join(" @ ") || String(base.organization ?? "")).trim();
      return {
        editedValue: { ...base, role, organization },
        editedLabel: organization ? `${role} @ ${organization}` : role,
      };
    }
    case "education": {
      const parts = trimmed.split(/\s+[—-]\s+/);
      const degree = parts.length > 1 ? parts[0].trim() : String(base.degree ?? "").trim();
      const institution =
        parts.length > 1
          ? parts.slice(1).join(" — ").trim()
          : trimmed || String(base.institution ?? "").trim();
      return {
        editedValue: { ...base, degree: degree || undefined, institution },
        editedLabel: [degree, institution].filter(Boolean).join(" — "),
      };
    }
    default:
      return { editedValue: originalVal };
  }
}
