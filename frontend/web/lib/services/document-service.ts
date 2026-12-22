import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import {
  extractDocumentProfile,
  streamExtractDocumentProfile,
} from "@/lib/ai-client";
import { ServiceError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  getProfileForUser,
  normalizeStringList,
  type CandidateProfileDto,
} from "@/lib/services/profile-service";
import type {
  DocumentKind,
  EducationRecord,
  ExperienceRecord,
  ExtractedDocumentProfile,
  LanguageRecord,
  ProfileFieldMetadata,
  ProjectRecord,
  VerificationStatus,
} from "@/lib/types/ai";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const VALID_DOCUMENT_KINDS: readonly DocumentKind[] = [
  "cv",
  "transcript",
  "certificate",
  "other",
];

const COUNTED_EXPERIENCE_TYPES = new Set([
  "full_time",
  "part_time",
  "internship",
  "research",
  "freelance",
]);

export interface EvidenceConflict {
  hasConflict: boolean;
  field: string;
  currentValue: string;
  suggestedValue: string;
  reason: string;
}

export interface UploadedDocumentDto {
  id: string;
  userId: string;
  fileName: string;
  mimeType: string;
  documentKind: DocumentKind;
  byteSize: number;
  sha256Hash: string;
  pageCount: number;
  extractionStatus: string;
  extractionError: string | null;
  extractionModel: string | null;
  schemaVersion: string;
  warnings: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ProfileEvidenceDto {
  id: string;
  userId: string;
  documentId: string | null;
  documentFileName?: string | null;
  category: string;
  attributeKey: string;
  displayLabel: string;
  value: unknown;
  status: VerificationStatus;
  pageNumber: number | null;
  evidenceSnippet: string;
  confidence: number | null;
  confidenceLabel: string | null;
  extractionModel: string | null;
  schemaVersion: string;
  extractedAt: string;
  confirmedAt: string | null;
  rejectedAt: string | null;
  verifiedAt: string | null;
  verificationMethod: string | null;
  verifier: string | null;
  conflict: EvidenceConflict | null;
}

export interface DocumentsCenterResponse {
  documents: UploadedDocumentDto[];
  evidences: ProfileEvidenceDto[];
  deduplicated?: boolean;
}

export interface ReviewEvidenceInput {
  action: "confirm" | "edit_and_confirm" | "reject";
  editedValue?: unknown;
  editedLabel?: string;
}

function getPrivateStorageRoot(): string {
  const configured = process.env.DOCUMENT_STORAGE_DIR?.trim();
  return configured
    ? path.resolve(configured)
    : path.resolve(process.cwd(), "storage", "documents");
}

function sanitizePathSegment(value: string, label: string): string {
  const cleaned = value.trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
    throw new ServiceError(400, `Invalid ${label}.`, "VALIDATION_ERROR");
  }
  return cleaned;
}

function sanitizeDisplayFileName(rawName: string): string {
  const base = path.basename(rawName || "document.pdf").trim();
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return safe || "document.pdf";
}

export function validateDocumentFile(
  buffer: Uint8Array,
  filename: string
): { fileType: "pdf" | "docx"; safeName: string; mimeType: string } {
  if (!buffer || buffer.byteLength === 0) {
    throw new ServiceError(400, "Uploaded file is empty.", "EMPTY_DOCUMENT");
  }
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new ServiceError(
      400,
      "File exceeds maximum allowed size of 10 MB.",
      "DOCUMENT_TOO_LARGE"
    );
  }

  const safeName = sanitizeDisplayFileName(filename);
  const ext = path.extname(safeName).toLowerCase();

  const isPdfSignature =
    buffer.byteLength >= 5 &&
    buffer[0] === 0x25 && // %
    buffer[1] === 0x50 && // P
    buffer[2] === 0x44 && // D
    buffer[3] === 0x46 && // F
    buffer[4] === 0x2d; // -

  const isZipSignature =
    buffer.byteLength >= 4 &&
    buffer[0] === 0x50 && // P
    buffer[1] === 0x4b && // K
    ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
      (buffer[2] === 0x05 && buffer[3] === 0x06));

  if (isPdfSignature) {
    if (ext && ext !== ".pdf") {
      throw new ServiceError(
        400,
        `File extension '${ext}' does not match PDF file signature.`,
        "SIGNATURE_MISMATCH"
      );
    }
    return { fileType: "pdf", safeName, mimeType: "application/pdf" };
  }

  if (isZipSignature) {
    if (ext && ext !== ".docx") {
      throw new ServiceError(
        400,
        `File extension '${ext}' does not match DOCX archive signature.`,
        "SIGNATURE_MISMATCH"
      );
    }
    return {
      fileType: "docx",
      safeName,
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
  }

  throw new ServiceError(
    400,
    "Unsupported or invalid file signature. Only valid PDF and DOCX documents are accepted.",
    "INVALID_DOCUMENT_TYPE"
  );
}

function buildPrivateFilePath(
  userId: string,
  docId: string,
  ext: "pdf" | "docx"
): string {
  const root = getPrivateStorageRoot();
  const safeUser = sanitizePathSegment(userId, "userId");
  const safeDoc = sanitizePathSegment(docId, "documentId");
  const target = path.resolve(root, safeUser, `${safeDoc}.${ext}`);
  if (!target.startsWith(root + path.sep)) {
    throw new ServiceError(400, "Invalid storage path.", "VALIDATION_ERROR");
  }
  return target;
}

function getSupabaseStorageConfig(): {
  url: string;
  serviceRoleKey: string;
  bucket: string;
} | null {
  let url =
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  if (!url || !serviceRoleKey) {
    return null;
  }
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    url = url.includes(".") ? `https://${url}` : `https://${url}.supabase.co`;
  }
  const bucket =
    process.env.SUPABASE_STORAGE_BUCKET?.trim() || "candidate-documents";
  return {
    url: url.replace(/\/+$/, ""),
    serviceRoleKey,
    bucket,
  };
}

async function persistStoredDocument(
  userId: string,
  docId: string,
  ext: "pdf" | "docx",
  buffer: Uint8Array,
  mimeType: string
): Promise<string> {
  const safeUser = sanitizePathSegment(userId, "userId");
  const safeDoc = sanitizePathSegment(docId, "documentId");
  const supabase = getSupabaseStorageConfig();

  if (supabase) {
    const objectKey = `${safeUser}/${safeDoc}.${ext}`;
    const res = await fetch(
      `${supabase.url}/storage/v1/object/${encodeURIComponent(supabase.bucket)}/${objectKey}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${supabase.serviceRoleKey}`,
          apikey: supabase.serviceRoleKey,
          "Content-Type": mimeType,
          "x-upsert": "true",
        },
        body: new Uint8Array(buffer),
        signal: AbortSignal.timeout(20_000),
      }
    );
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      const detail = errBody.slice(0, 200).trim();
      throw new ServiceError(
        502,
        `Failed to store uploaded document in Supabase Storage (${res.status}${detail ? `: ${detail}` : ""}).`,
        "STORAGE_UPLOAD_FAILED"
      );
    }
    return `supabase://${supabase.bucket}/${objectKey}`;
  }

  const storagePath = buildPrivateFilePath(userId, docId, ext);
  await fs.mkdir(path.dirname(storagePath), { recursive: true });
  await fs.writeFile(storagePath, buffer);
  return storagePath;
}

async function safeDeleteFile(filePath: string | null | undefined): Promise<void> {
  if (!filePath) return;
  if (filePath.startsWith("supabase://")) {
    const supabase = getSupabaseStorageConfig();
    if (!supabase) return;
    const withoutScheme = filePath.slice("supabase://".length);
    const slashIdx = withoutScheme.indexOf("/");
    if (slashIdx <= 0) return;
    const bucket = withoutScheme.slice(0, slashIdx);
    const objectKey = withoutScheme.slice(slashIdx + 1);
    try {
      await fetch(
        `${supabase.url}/storage/v1/object/${encodeURIComponent(bucket)}/${objectKey}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${supabase.serviceRoleKey}`,
            apikey: supabase.serviceRoleKey,
          },
          signal: AbortSignal.timeout(10_000),
        }
      );
    } catch {
      // Ignore network/already-deleted cleanup failures cleanly
    }
    return;
  }
  try {
    await fs.unlink(filePath);
  } catch {
    // Ignore already-deleted or mocked paths cleanly
  }
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function confidenceLabelToScore(label: string | null | undefined): number {
  if (label === "high") return 0.9;
  if (label === "low") return 0.4;
  return 0.65;
}

function parseYearMonthIndex(
  raw: string | null | undefined,
  isEnd = false
): number | null {
  if (!raw || !raw.trim()) return null;
  const s = raw.trim();
  const iso = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/.exec(s);
  if (iso) {
    const y = Number.parseInt(iso[1], 10);
    const m = Number.parseInt(iso[2], 10);
    if (y >= 1970 && y <= 2050 && m >= 1 && m <= 12) {
      return y * 12 + (m - 1);
    }
  }
  const yr = /^(\d{4})$/.exec(s);
  if (yr) {
    const y = Number.parseInt(yr[1], 10);
    if (y >= 1970 && y <= 2050) {
      return y * 12 + (isEnd ? 11 : 0);
    }
  }
  return null;
}

export function computeExperienceYearsFromRecords(
  records: ExperienceRecord[],
  referenceDate: Date = new Date()
): number {
  const refIdx = referenceDate.getUTCFullYear() * 12 + referenceDate.getUTCMonth();
  const intervals: Array<[number, number]> = [];

  for (const rec of records) {
    if (!COUNTED_EXPERIENCE_TYPES.has(rec.experience_type)) {
      continue;
    }
    const startIdx = parseYearMonthIndex(rec.start_date, false);
    const endIdx =
      rec.is_current && !rec.end_date
        ? refIdx
        : parseYearMonthIndex(rec.end_date, true);
    if (startIdx !== null && endIdx !== null && endIdx >= startIdx) {
      intervals.push([startIdx, endIdx]);
    } else if (typeof rec.duration_months === "number" && rec.duration_months > 0) {
      const approxMonths = Math.max(1, Math.round(rec.duration_months));
      intervals.push([refIdx - approxMonths + 1, refIdx]);
    }
  }

  if (intervals.length === 0) {
    return 0;
  }

  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [intervals[0]];
  for (let i = 1; i < intervals.length; i += 1) {
    const [s, e] = intervals[i];
    const last = merged[merged.length - 1];
    if (s <= last[1] + 1) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }
  const totalMonths = merged.reduce((sum, [s, e]) => sum + (e - s + 1), 0);
  return Math.round((totalMonths / 12) * 100) / 100;
}

function toDocumentDto(row: {
  id: string;
  userId: string;
  fileName: string;
  mimeType: string;
  documentKind: string;
  byteSize: number;
  sha256Hash: string;
  pageCount: number;
  extractionStatus: string;
  extractionError: string | null;
  extractionModel: string | null;
  schemaVersion: string;
  warningsJson: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}): UploadedDocumentDto {
  return {
    id: row.id,
    userId: row.userId,
    fileName: row.fileName,
    mimeType: row.mimeType,
    documentKind: VALID_DOCUMENT_KINDS.includes(row.documentKind as DocumentKind)
      ? (row.documentKind as DocumentKind)
      : "cv",
    byteSize: row.byteSize,
    sha256Hash: row.sha256Hash,
    pageCount: row.pageCount,
    extractionStatus: row.extractionStatus,
    extractionError: row.extractionError ?? null,
    extractionModel: row.extractionModel ?? null,
    schemaVersion: row.schemaVersion,
    warnings: safeJsonParse<string[]>(row.warningsJson, []),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}

function toEvidenceDto(
  row: {
    id: string;
    userId: string;
    documentId: string | null;
    category: string;
    attributeKey: string;
    displayLabel: string;
    valueJson: string;
    status: string;
    pageNumber: number | null;
    evidenceSnippet: string;
    confidence: number | null;
    confidenceLabel: string | null;
    extractionModel: string | null;
    schemaVersion: string;
    extractedAt: Date | string;
    confirmedAt: Date | string | null;
    rejectedAt: Date | string | null;
    verifiedAt: Date | string | null;
    verificationMethod: string | null;
    verifier: string | null;
    conflictWithJson: string | null;
    document?: { fileName: string } | null;
  }
): ProfileEvidenceDto {
  const isoOrNull = (d: Date | string | null | undefined): string | null =>
    !d ? null : d instanceof Date ? d.toISOString() : String(d);

  return {
    id: row.id,
    userId: row.userId,
    documentId: row.documentId ?? null,
    documentFileName: row.document?.fileName ?? null,
    category: row.category,
    attributeKey: row.attributeKey,
    displayLabel: row.displayLabel,
    value: safeJsonParse<unknown>(row.valueJson, null),
    status: row.status as VerificationStatus,
    pageNumber: row.pageNumber ?? null,
    evidenceSnippet: row.evidenceSnippet ?? "",
    confidence: row.confidence ?? null,
    confidenceLabel: row.confidenceLabel ?? null,
    extractionModel: row.extractionModel ?? null,
    schemaVersion: row.schemaVersion,
    extractedAt: isoOrNull(row.extractedAt) ?? new Date(0).toISOString(),
    confirmedAt: isoOrNull(row.confirmedAt),
    rejectedAt: isoOrNull(row.rejectedAt),
    verifiedAt: isoOrNull(row.verifiedAt),
    verificationMethod: row.verificationMethod ?? null,
    verifier: row.verifier ?? null,
    conflict: safeJsonParse<EvidenceConflict | null>(row.conflictWithJson, null),
  };
}

interface CandidateEvidenceSeed {
  category: string;
  attributeKey: string;
  displayLabel: string;
  value: unknown;
  pageNumber: number | null;
  evidenceSnippet: string;
  confidenceLabel: "high" | "medium" | "low";
  conflict: EvidenceConflict | null;
}

function buildEvidenceSeeds(
  extracted: ExtractedDocumentProfile,
  profile: CandidateProfileDto
): CandidateEvidenceSeed[] {
  const seeds: CandidateEvidenceSeed[] = [];

  if (extracted.graduation_year?.value) {
    const parsed = Number.parseInt(extracted.graduation_year.value.trim(), 10);
    if (Number.isInteger(parsed) && parsed >= 1990 && parsed <= 2040) {
      const hasConflict =
        Boolean(profile.fieldMetadata.graduation_year) &&
        profile.graduationYear !== parsed;
      seeds.push({
        category: "graduation_year",
        attributeKey: "graduation_year",
        displayLabel: `Graduation Year: ${parsed}`,
        value: { graduationYear: parsed },
        pageNumber: extracted.graduation_year.page_number ?? null,
        evidenceSnippet: extracted.graduation_year.evidence_snippet,
        confidenceLabel: extracted.graduation_year.confidence,
        conflict: hasConflict
          ? {
              hasConflict: true,
              field: "graduationYear",
              currentValue: String(profile.graduationYear),
              suggestedValue: String(parsed),
              reason: `Profile currently lists ${profile.graduationYear}, while document states ${parsed}.`,
            }
          : null,
      });
    }
  }

  if (extracted.education_level?.value?.trim()) {
    const val = extracted.education_level.value.trim();
    const hasConflict =
      Boolean(profile.educationLevel?.trim()) &&
      Boolean(profile.fieldMetadata.education_level) &&
      profile.educationLevel.trim().toLowerCase() !== val.toLowerCase();
    seeds.push({
      category: "education_level",
      attributeKey: "education_level",
      displayLabel: `Education Level: ${val}`,
      value: { educationLevel: val },
      pageNumber: extracted.education_level.page_number ?? null,
      evidenceSnippet: extracted.education_level.evidence_snippet,
      confidenceLabel: extracted.education_level.confidence,
      conflict: hasConflict
        ? {
            hasConflict: true,
            field: "educationLevel",
            currentValue: profile.educationLevel,
            suggestedValue: val,
            reason: `Profile lists '${profile.educationLevel}', while document states '${val}'.`,
          }
        : null,
    });
  }

  if (extracted.location?.value?.trim()) {
    const val = extracted.location.value.trim();
    const hasConflict =
      Boolean(profile.location?.trim()) &&
      profile.location.trim().toLowerCase() !== val.toLowerCase();
    seeds.push({
      category: "location",
      attributeKey: "location",
      displayLabel: `Location: ${val}`,
      value: { location: val },
      pageNumber: extracted.location.page_number ?? null,
      evidenceSnippet: extracted.location.evidence_snippet,
      confidenceLabel: extracted.location.confidence,
      conflict: hasConflict
        ? {
            hasConflict: true,
            field: "location",
            currentValue: profile.location,
            suggestedValue: val,
            reason: `Profile lists '${profile.location}', while document lists '${val}'.`,
          }
        : null,
    });
  }

  if (extracted.target_role?.value?.trim()) {
    const val = extracted.target_role.value.trim();
    const hasConflict =
      Boolean(profile.targetRole?.trim()) &&
      profile.targetRole.trim().toLowerCase() !== val.toLowerCase();
    seeds.push({
      category: "target_role",
      attributeKey: "target_role",
      displayLabel: `Target Role: ${val}`,
      value: { targetRole: val },
      pageNumber: extracted.target_role.page_number ?? null,
      evidenceSnippet: extracted.target_role.evidence_snippet,
      confidenceLabel: extracted.target_role.confidence,
      conflict: hasConflict
        ? {
            hasConflict: true,
            field: "targetRole",
            currentValue: profile.targetRole,
            suggestedValue: val,
            reason: `Profile lists '${profile.targetRole}', while document suggests '${val}'.`,
          }
        : null,
    });
  }

  for (const edu of extracted.education_records ?? []) {
    const key = `education:${edu.institution.trim().toLowerCase()}::${(edu.degree ?? "").trim().toLowerCase()}`;
    const existingMatch = profile.educationRecords.find(
      (e) =>
        e.institution.trim().toLowerCase() === edu.institution.trim().toLowerCase() &&
        (e.degree ?? "").trim().toLowerCase() === (edu.degree ?? "").trim().toLowerCase()
    );
    const hasConflict =
      Boolean(existingMatch?.graduation_year) &&
      Boolean(edu.graduation_year) &&
      existingMatch?.graduation_year !== edu.graduation_year;
    seeds.push({
      category: "education",
      attributeKey: key,
      displayLabel: [edu.degree, edu.field_of_study, edu.institution]
        .filter(Boolean)
        .join(" — "),
      value: edu,
      pageNumber: edu.page_number ?? null,
      evidenceSnippet: edu.evidence_snippet,
      confidenceLabel: edu.confidence,
      conflict: hasConflict
        ? {
            hasConflict: true,
            field: "educationRecords",
            currentValue: String(existingMatch?.graduation_year),
            suggestedValue: String(edu.graduation_year),
            reason: `Existing education record at ${edu.institution} has graduation year ${existingMatch?.graduation_year}, document states ${edu.graduation_year}.`,
          }
        : null,
    });
  }

  for (const exp of extracted.experience_records ?? []) {
    const key = `experience:${exp.role.trim().toLowerCase()}::${exp.organization.trim().toLowerCase()}::${exp.start_date ?? ""}`;
    const durLabel =
      typeof exp.duration_months === "number"
        ? ` (${exp.duration_months} mo)`
        : "";
    seeds.push({
      category: "experience",
      attributeKey: key,
      displayLabel: `${exp.role} at ${exp.organization}${durLabel}`,
      value: exp,
      pageNumber: exp.page_number ?? null,
      evidenceSnippet: exp.evidence_snippet,
      confidenceLabel: exp.confidence,
      conflict: null,
    });
  }

  for (const proj of extracted.project_records ?? []) {
    const key = `project:${proj.name.trim().toLowerCase()}`;
    seeds.push({
      category: "project",
      attributeKey: key,
      displayLabel: proj.name,
      value: proj,
      pageNumber: proj.page_number ?? null,
      evidenceSnippet: proj.evidence_snippet,
      confidenceLabel: proj.confidence,
      conflict: null,
    });
  }

  for (const sk of extracted.skills ?? []) {
    const val = sk.value.trim();
    if (!val) continue;
    seeds.push({
      category: "skill",
      attributeKey: `skill:${val.toLowerCase()}`,
      displayLabel: val,
      value: { name: val },
      pageNumber: sk.page_number ?? null,
      evidenceSnippet: sk.evidence_snippet,
      confidenceLabel: sk.confidence,
      conflict: null,
    });
  }

  for (const lang of extracted.languages ?? []) {
    const name = lang.language.trim();
    if (!name) continue;
    const label = lang.proficiency ? `${name} (${lang.proficiency})` : name;
    seeds.push({
      category: "language",
      attributeKey: `language:${name.toLowerCase()}`,
      displayLabel: label,
      value: lang,
      pageNumber: lang.page_number ?? null,
      evidenceSnippet: lang.evidence_snippet,
      confidenceLabel: lang.confidence,
      conflict: null,
    });
  }

  for (const cert of extracted.certifications ?? []) {
    const val = cert.value.trim();
    if (!val) continue;
    seeds.push({
      category: "certification",
      attributeKey: `certification:${val.toLowerCase()}`,
      displayLabel: val,
      value: { name: val },
      pageNumber: cert.page_number ?? null,
      evidenceSnippet: cert.evidence_snippet,
      confidenceLabel: cert.confidence,
      conflict: null,
    });
  }

  for (const ach of extracted.achievements ?? []) {
    const val = ach.value.trim();
    if (!val) continue;
    seeds.push({
      category: "achievement",
      attributeKey: `achievement:${val.toLowerCase().slice(0, 60)}`,
      displayLabel: val,
      value: { description: val },
      pageNumber: ach.page_number ?? null,
      evidenceSnippet: ach.evidence_snippet,
      confidenceLabel: ach.confidence,
      conflict: null,
    });
  }

  return seeds;
}

export async function uploadAndExtractDocumentForUser(
  userId: string,
  input: {
    buffer: Uint8Array;
    filename: string;
    documentKind?: string;
    forceReprocess?: boolean;
  }
): Promise<{
  document: UploadedDocumentDto;
  evidences: ProfileEvidenceDto[];
  deduplicated: boolean;
}> {
  const { fileType, safeName, mimeType } = validateDocumentFile(
    input.buffer,
    input.filename
  );
  const documentKind: DocumentKind = VALID_DOCUMENT_KINDS.includes(
    input.documentKind as DocumentKind
  )
    ? (input.documentKind as DocumentKind)
    : "cv";

  const profile = await getProfileForUser(userId);
  const sha256Hash = crypto
    .createHash("sha256")
    .update(input.buffer)
    .digest("hex");

  if (!input.forceReprocess) {
    const existingDoc = await prisma.uploadedDocument.findFirst({
      where: {
        userId,
        sha256Hash,
        extractionStatus: "completed",
      },
      include: { evidences: { orderBy: { createdAt: "asc" } } },
    });
    if (existingDoc) {
      return {
        document: toDocumentDto(existingDoc),
        evidences: existingDoc.evidences.map((ev) =>
          toEvidenceDto({ ...ev, document: { fileName: existingDoc.fileName } })
        ),
        deduplicated: true,
      };
    }
  }

  const docId = crypto.randomUUID().replace(/-/g, "");
  const storagePath = await persistStoredDocument(
    userId,
    docId,
    fileType,
    input.buffer,
    mimeType
  );

  const createdDoc = await prisma.uploadedDocument.create({
    data: {
      id: docId,
      userId,
      fileName: safeName,
      mimeType,
      documentKind,
      byteSize: input.buffer.byteLength,
      sha256Hash,
      storagePath,
      extractionStatus: "processing",
    },
  });

  let extracted: ExtractedDocumentProfile;
  try {
    extracted = await extractDocumentProfile({
      buffer: input.buffer,
      filename: safeName,
      mimeType,
      documentKind,
    });
  } catch (err) {
    await prisma.uploadedDocument.update({
      where: { id: createdDoc.id },
      data: {
        extractionStatus: "failed",
        extractionError:
          err instanceof Error ? err.message.slice(0, 400) : "Extraction failed.",
      },
    });
    await safeDeleteFile(storagePath);
    throw err;
  }

  return persistExtractedDocumentForUser({
    userId,
    createdDocId: createdDoc.id,
    safeName,
    profile,
    extracted,
  });
}

async function persistExtractedDocumentForUser(params: {
  userId: string;
  createdDocId: string;
  safeName: string;
  profile: CandidateProfileDto;
  extracted: ExtractedDocumentProfile;
}) {
  const { userId, createdDocId, safeName, profile, extracted } = params;
  const seeds = buildEvidenceSeeds(extracted, profile);
  const now = new Date();

  const [, updatedDoc, createdEvidences] = await prisma.$transaction(async (tx) => {
    const docUpdate = await tx.uploadedDocument.update({
      where: { id: createdDocId },
      data: {
        pageCount: extracted.page_count,
        extractionStatus: "completed",
        extractionModel: extracted.extraction_model,
        schemaVersion: extracted.schema_version,
        warningsJson: JSON.stringify(extracted.warnings ?? []),
        extractedSummaryJson: JSON.stringify({
          computed_experience_years: extracted.computed_experience_years,
          computed_total_experience_months:
            extracted.computed_total_experience_months,
        }),
      },
    });

    let createdRows: Awaited<ReturnType<typeof tx.profileEvidence.findMany>> = [];
    if (seeds.length > 0) {
      const evidencePayloads = seeds.map((seed) => ({
        userId,
        documentId: createdDocId,
        category: seed.category,
        attributeKey: seed.attributeKey,
        displayLabel: seed.displayLabel.slice(0, 240),
        valueJson: JSON.stringify(seed.value),
        status: "document_extracted",
        pageNumber: seed.pageNumber,
        evidenceSnippet: (seed.evidenceSnippet || "").slice(0, 600),
        confidence: confidenceLabelToScore(seed.confidenceLabel),
        confidenceLabel: seed.confidenceLabel,
        extractionModel: extracted.extraction_model,
        schemaVersion: extracted.schema_version,
        extractedAt: now,
        confirmedAt: null,
        rejectedAt: null,
        verifiedAt: null, // Strictly reserved for independent verification
        conflictWithJson: seed.conflict ? JSON.stringify(seed.conflict) : null,
      }));
      if (
        typeof tx.profileEvidence.createMany === "function" &&
        typeof tx.profileEvidence.findMany === "function"
      ) {
        await tx.profileEvidence.createMany({ data: evidencePayloads });
        createdRows = await tx.profileEvidence.findMany({
          where: { userId, documentId: createdDocId },
          orderBy: { createdAt: "asc" },
        });
      } else {
        for (const payload of evidencePayloads) {
          createdRows.push(await tx.profileEvidence.create({ data: payload }));
        }
      }
    }

    // Only populate cvFileName if empty — never silently overwrite existing profile attributes
    if (!profile.cvFileName) {
      await tx.candidateProfile.update({
        where: { userId },
        data: { cvFileName: safeName },
      });
    }

    return [null, docUpdate, createdRows];
  }, { timeout: 30000 });

  return {
    document: toDocumentDto(updatedDoc),
    evidences: createdEvidences.map((ev) =>
      toEvidenceDto({ ...ev, document: { fileName: updatedDoc.fileName } })
    ),
    deduplicated: false,
  };
}

export async function prepareDocumentStreamForUser(
  userId: string,
  input: {
    buffer: Uint8Array;
    filename: string;
    documentKind?: string;
    forceReprocess?: boolean;
  },
  signal?: AbortSignal
) {
  const { fileType, safeName, mimeType } = validateDocumentFile(
    input.buffer,
    input.filename
  );
  const documentKind: DocumentKind = VALID_DOCUMENT_KINDS.includes(
    input.documentKind as DocumentKind
  )
    ? (input.documentKind as DocumentKind)
    : "cv";

  const profile = await getProfileForUser(userId);
  const sha256Hash = crypto
    .createHash("sha256")
    .update(input.buffer)
    .digest("hex");

  if (!input.forceReprocess) {
    const existingDoc = await prisma.uploadedDocument.findFirst({
      where: {
        userId,
        sha256Hash,
        extractionStatus: "completed",
      },
      include: { evidences: { orderBy: { createdAt: "asc" } } },
    });
    if (existingDoc) {
      const encoder = new TextEncoder();
      const dedupPayload = {
        document: toDocumentDto(existingDoc),
        evidences: existingDoc.evidences.map((ev) =>
          toEvidenceDto({ ...ev, document: { fileName: existingDoc.fileName } })
        ),
        deduplicated: true,
      };
      const fastStream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              `id: 1\ndata: ${JSON.stringify({ type: "start", runId: `doc_dedup_${existingDoc.id.slice(0, 8)}` })}\n\n`
            )
          );
          controller.enqueue(
            encoder.encode(
              `id: 2\ndata: ${JSON.stringify({ type: "step", id: "parse", label: "Loaded previously extracted evidence", status: "done", detail: existingDoc.fileName })}\n\n`
            )
          );
          controller.enqueue(
            encoder.encode(
              `id: 3\ndata: ${JSON.stringify({ type: "done", summary: dedupPayload })}\n\n`
            )
          );
          controller.close();
        },
      });
      return {
        upstream: fastStream,
        finalizeOnDone: async () => {},
        cleanupOnError: async () => {},
      };
    }
  }

  const docId = crypto.randomUUID().replace(/-/g, "");
  const storagePath = await persistStoredDocument(
    userId,
    docId,
    fileType,
    input.buffer,
    mimeType
  );

  const createdDoc = await prisma.uploadedDocument.create({
    data: {
      id: docId,
      userId,
      fileName: safeName,
      mimeType,
      documentKind,
      byteSize: input.buffer.byteLength,
      sha256Hash,
      storagePath,
      extractionStatus: "processing",
    },
  });

  let upstream: ReadableStream<Uint8Array>;
  try {
    upstream = await streamExtractDocumentProfile(
      {
        buffer: input.buffer,
        filename: safeName,
        mimeType,
        documentKind,
      },
      signal
    );
  } catch (err) {
    await prisma.uploadedDocument.update({
      where: { id: createdDoc.id },
      data: {
        extractionStatus: "failed",
        extractionError:
          err instanceof Error ? err.message.slice(0, 400) : "Extraction failed.",
      },
    });
    await safeDeleteFile(storagePath);
    throw err;
  }

  let finished = false;
  async function finalizeOnDone(summary?: Record<string, unknown>) {
    finished = true;
    if (!summary) return;
    await persistExtractedDocumentForUser({
      userId,
      createdDocId: createdDoc.id,
      safeName,
      profile,
      extracted: summary as unknown as ExtractedDocumentProfile,
    });
  }

  async function cleanupOnError() {
    if (finished) return;
    await prisma.uploadedDocument.update({
      where: { id: createdDoc.id },
      data: {
        extractionStatus: "failed",
        extractionError: "Extraction cancelled or failed mid-stream.",
      },
    });
    await safeDeleteFile(storagePath);
  }

  return { upstream, finalizeOnDone, cleanupOnError };
}

export async function listDocumentsAndEvidenceForUser(
  userId: string
): Promise<DocumentsCenterResponse> {
  const [docs, evidences] = await Promise.all([
    prisma.uploadedDocument.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.profileEvidence.findMany({
      where: { userId },
      include: { document: { select: { fileName: true } } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
  ]);

  return {
    documents: docs.map(toDocumentDto),
    evidences: evidences.map(toEvidenceDto),
  };
}

export async function getDocumentForUser(
  userId: string,
  documentId: string
): Promise<UploadedDocumentDto & { evidences: ProfileEvidenceDto[] }> {
  const row = await prisma.uploadedDocument.findFirst({
    where: { id: documentId, userId },
    include: { evidences: { orderBy: { createdAt: "asc" } } },
  });
  if (!row) {
    throw new ServiceError(404, "Document not found.", "NOT_FOUND");
  }
  return {
    ...toDocumentDto(row),
    evidences: row.evidences.map((ev) =>
      toEvidenceDto({ ...ev, document: { fileName: row.fileName } })
    ),
  };
}

export async function deleteDocumentForUser(
  userId: string,
  documentId: string
): Promise<void> {
  const existing = await prisma.uploadedDocument.findFirst({
    where: { id: documentId, userId },
  });
  if (!existing) {
    throw new ServiceError(404, "Document not found.", "NOT_FOUND");
  }

  await prisma.$transaction([
    prisma.profileEvidence.deleteMany({
      where: { documentId: existing.id, userId, status: "document_extracted" },
    }),
    prisma.uploadedDocument.delete({
      where: { id: existing.id },
    }),
  ]);

  await safeDeleteFile(existing.storagePath);
}

function applyEvidenceMutationToProfileDraft(params: {
  category: string;
  nextVal: unknown;
  documentId: string | null;
  nowIso: string;
  workingProfile: CandidateProfileDto;
  nextFieldMetadata: Record<string, ProfileFieldMetadata>;
  profileUpdateData: Record<string, unknown>;
}) {
  const {
    category,
    nextVal,
    documentId,
    nowIso,
    workingProfile,
    nextFieldMetadata,
    profileUpdateData,
  } = params;

  const setConfirmedMeta = (fieldKey: string) => {
    const prev = nextFieldMetadata[fieldKey];
    // NEVER set verifiedAt on student confirmation — verifiedAt is strictly reserved for independent verification
    nextFieldMetadata[fieldKey] = {
      verification_status: "user_confirmed",
      updated_at: nowIso,
      confirmed_at: nowIso,
      verified_at: null,
      verification_method: null,
      verifier: null,
      source_document_id: documentId ?? null,
      ...(prev?.freshness_days !== undefined
        ? { freshness_days: prev.freshness_days }
        : {}),
    };
  };

  switch (category) {
    case "graduation_year": {
      const obj = nextVal as { graduationYear?: unknown };
      const yr = Number(obj?.graduationYear);
      if (!Number.isInteger(yr) || yr < 1990 || yr > 2040) {
        throw new ServiceError(
          400,
          "graduationYear must be an integer between 1990 and 2040.",
          "VALIDATION_ERROR"
        );
      }
      workingProfile.graduationYear = yr;
      profileUpdateData.graduationYear = yr;
      setConfirmedMeta("graduation_year");
      break;
    }
    case "education_level": {
      const obj = nextVal as { educationLevel?: unknown };
      const level = String(obj?.educationLevel ?? "").trim();
      if (!level) {
        throw new ServiceError(
          400,
          "educationLevel cannot be empty.",
          "VALIDATION_ERROR"
        );
      }
      workingProfile.educationLevel = level;
      profileUpdateData.educationLevel = level;
      setConfirmedMeta("education_level");
      break;
    }
    case "target_role": {
      const obj = nextVal as { targetRole?: unknown };
      const role = String(obj?.targetRole ?? "").trim();
      workingProfile.targetRole = role;
      profileUpdateData.targetRole = role;
      setConfirmedMeta("target_role");
      break;
    }
    case "location": {
      const obj = nextVal as { location?: unknown };
      const loc = String(obj?.location ?? "").trim().slice(0, 120);
      workingProfile.location = loc;
      profileUpdateData.location = loc;
      setConfirmedMeta("location");
      break;
    }
    case "skill": {
      const obj = nextVal as { name?: unknown };
      const skillName =
        typeof nextVal === "string"
          ? nextVal.trim()
          : String(obj?.name ?? "").trim();
      if (!skillName) {
        throw new ServiceError(400, "Skill name cannot be empty.", "VALIDATION_ERROR");
      }
      const nextSkills = normalizeStringList([...workingProfile.skills, skillName], "skills");
      workingProfile.skills = nextSkills;
      profileUpdateData.skillsJson = JSON.stringify(nextSkills);
      setConfirmedMeta("skills");
      break;
    }
    case "language": {
      const rec = nextVal as LanguageRecord;
      const langName = String(rec?.language ?? "").trim();
      if (!langName) {
        throw new ServiceError(400, "Language cannot be empty.", "VALIDATION_ERROR");
      }
      const nextLangs = normalizeStringList([...workingProfile.languages, langName], "languages");
      workingProfile.languages = nextLangs;
      profileUpdateData.languagesJson = JSON.stringify(nextLangs);
      setConfirmedMeta("languages");
      break;
    }
    case "certification": {
      const obj = nextVal as { name?: unknown };
      const certName =
        typeof nextVal === "string"
          ? nextVal.trim()
          : String(obj?.name ?? "").trim();
      if (!certName) {
        throw new ServiceError(
          400,
          "Certification name cannot be empty.",
          "VALIDATION_ERROR"
        );
      }
      const nextCerts = normalizeStringList(
        [...workingProfile.certifications, certName],
        "certifications"
      );
      workingProfile.certifications = nextCerts;
      profileUpdateData.certificationsJson = JSON.stringify(nextCerts);
      setConfirmedMeta("certifications");
      break;
    }
    case "achievement": {
      const obj = nextVal as { description?: unknown };
      const achText =
        typeof nextVal === "string"
          ? nextVal.trim()
          : String(obj?.description ?? "").trim();
      if (!achText) {
        throw new ServiceError(
          400,
          "Achievement text cannot be empty.",
          "VALIDATION_ERROR"
        );
      }
      const nextAch = normalizeStringList(
        [...workingProfile.achievements, achText],
        "achievements"
      );
      workingProfile.achievements = nextAch;
      profileUpdateData.achievementRecordsJson = JSON.stringify(nextAch);
      setConfirmedMeta("achievements");
      break;
    }
    case "education": {
      const edu = nextVal as EducationRecord;
      if (!edu || typeof edu.institution !== "string" || !edu.institution.trim()) {
        throw new ServiceError(
          400,
          "Education institution is required.",
          "VALIDATION_ERROR"
        );
      }
      const key = `${edu.institution.trim().toLowerCase()}::${(edu.degree ?? "").trim().toLowerCase()}`;
      const filtered = workingProfile.educationRecords.filter(
        (item) =>
          `${item.institution.trim().toLowerCase()}::${(item.degree ?? "").trim().toLowerCase()}` !==
          key
      );
      const nextEdu = [...filtered, edu];
      workingProfile.educationRecords = nextEdu;
      profileUpdateData.educationRecordsJson = JSON.stringify(nextEdu);
      if (edu.graduation_year && Number.isInteger(edu.graduation_year)) {
        workingProfile.graduationYear = edu.graduation_year;
        profileUpdateData.graduationYear = edu.graduation_year;
        setConfirmedMeta("graduation_year");
      }
      setConfirmedMeta("education_level");
      break;
    }
    case "experience": {
      const exp = nextVal as ExperienceRecord;
      if (
        !exp ||
        typeof exp.role !== "string" ||
        !exp.role.trim() ||
        typeof exp.organization !== "string" ||
        !exp.organization.trim()
      ) {
        throw new ServiceError(
          400,
          "Experience role and organization are required.",
          "VALIDATION_ERROR"
        );
      }
      const key = `${exp.role.trim().toLowerCase()}::${exp.organization.trim().toLowerCase()}::${exp.start_date ?? ""}`;
      const filtered = workingProfile.experienceRecords.filter(
        (item) =>
          `${item.role.trim().toLowerCase()}::${item.organization.trim().toLowerCase()}::${item.start_date ?? ""}` !==
          key
      );
      const nextExp = [...filtered, exp];
      workingProfile.experienceRecords = nextExp;
      profileUpdateData.experienceRecordsJson = JSON.stringify(nextExp);
      const computedYears = computeExperienceYearsFromRecords(nextExp);
      if (computedYears > 0 || workingProfile.experienceYears === null) {
        workingProfile.experienceYears = computedYears;
        profileUpdateData.experienceYears = computedYears;
      }
      setConfirmedMeta("experience_years");
      break;
    }
    case "project": {
      const proj = nextVal as ProjectRecord;
      if (!proj || typeof proj.name !== "string" || !proj.name.trim()) {
        throw new ServiceError(400, "Project name is required.", "VALIDATION_ERROR");
      }
      const key = proj.name.trim().toLowerCase();
      const filtered = workingProfile.projectRecords.filter(
        (item) => item.name.trim().toLowerCase() !== key
      );
      const nextProj = [...filtered, proj];
      workingProfile.projectRecords = nextProj;
      profileUpdateData.projectRecordsJson = JSON.stringify(nextProj);
      // Explicitly does NOT increment profileUpdateData.experienceYears
      setConfirmedMeta("project_records");
      break;
    }
    default:
      throw new ServiceError(
        400,
        `Unsupported evidence category '${category}'.`,
        "VALIDATION_ERROR"
      );
  }
}

export async function reviewProfileEvidence(
  userId: string,
  evidenceId: string,
  input: ReviewEvidenceInput
): Promise<{
  evidence: ProfileEvidenceDto;
  profile: CandidateProfileDto;
}> {
  if (
    input.action !== "confirm" &&
    input.action !== "edit_and_confirm" &&
    input.action !== "reject"
  ) {
    throw new ServiceError(
      400,
      "action must be confirm, edit_and_confirm, or reject.",
      "VALIDATION_ERROR"
    );
  }

  const existing = await prisma.profileEvidence.findFirst({
    where: { id: evidenceId, userId },
    include: { document: { select: { fileName: true } } },
  });
  if (!existing) {
    throw new ServiceError(404, "Evidence suggestion not found.", "NOT_FOUND");
  }

  if (input.action === "reject") {
    const rejectedRow = await prisma.profileEvidence.update({
      where: { id: existing.id },
      data: {
        status: "rejected",
        rejectedAt: new Date(),
        confirmedAt: null,
        verifiedAt: null,
      },
      include: { document: { select: { fileName: true } } },
    });
    const currentProfile = await getProfileForUser(userId);
    return {
      evidence: toEvidenceDto(rejectedRow),
      profile: currentProfile,
    };
  }

  const profile = await getProfileForUser(userId);
  const workingProfile: CandidateProfileDto = {
    ...profile,
    skills: [...profile.skills],
    languages: [...profile.languages],
    certifications: [...profile.certifications],
    achievements: [...profile.achievements],
    educationRecords: [...profile.educationRecords],
    experienceRecords: [...profile.experienceRecords],
    projectRecords: [...profile.projectRecords],
  };
  const now = new Date();
  const nowIso = now.toISOString();

  const currentVal = safeJsonParse<Record<string, unknown>>(
    existing.valueJson,
    {}
  );
  const nextVal =
    input.action === "edit_and_confirm" && input.editedValue !== undefined
      ? input.editedValue
      : currentVal;
  const nextLabel =
    input.action === "edit_and_confirm" &&
    typeof input.editedLabel === "string" &&
    input.editedLabel.trim()
      ? input.editedLabel.trim().slice(0, 240)
      : existing.displayLabel;

  const nextFieldMetadata: Record<string, ProfileFieldMetadata> = {
    ...profile.fieldMetadata,
  };
  const profileUpdateData: Record<string, unknown> = {};

  applyEvidenceMutationToProfileDraft({
    category: existing.category,
    nextVal,
    documentId: existing.documentId ?? null,
    nowIso,
    workingProfile,
    nextFieldMetadata,
    profileUpdateData,
  });

  profileUpdateData.fieldMetadataJson = JSON.stringify(nextFieldMetadata);

  const [updatedEvidence] = await prisma.$transaction([
    prisma.profileEvidence.update({
      where: { id: existing.id },
      data: {
        status: "user_confirmed",
        displayLabel: nextLabel,
        valueJson: JSON.stringify(nextVal),
        confirmedAt: now,
        rejectedAt: null,
        verifiedAt: null, // Explicitly preserved null upon student confirmation
        conflictWithJson: null,
      },
      include: { document: { select: { fileName: true } } },
    }),
    prisma.candidateProfile.update({
      where: { userId },
      data: profileUpdateData,
    }),
  ]);

  const updatedProfile = await getProfileForUser(userId);
  return {
    evidence: toEvidenceDto(updatedEvidence),
    profile: updatedProfile,
  };
}

export async function bulkReviewProfileEvidence(
  userId: string,
  input: { ids: string[]; action: "confirm" | "reject" }
): Promise<{
  evidences: ProfileEvidenceDto[];
  profile: CandidateProfileDto;
}> {
  if (input.action !== "confirm" && input.action !== "reject") {
    throw new ServiceError(
      400,
      "action must be confirm or reject.",
      "VALIDATION_ERROR"
    );
  }
  const uniqueIds = Array.from(
    new Set(
      (Array.isArray(input.ids) ? input.ids : [])
        .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        .map((id) => id.trim())
    )
  ).slice(0, 100);

  if (uniqueIds.length === 0) {
    throw new ServiceError(400, "ids must be a non-empty array.", "VALIDATION_ERROR");
  }

  const rows = await prisma.profileEvidence.findMany({
    where: { userId, id: { in: uniqueIds } },
    include: { document: { select: { fileName: true } } },
  });
  if (rows.length === 0) {
    throw new ServiceError(404, "No matching evidence suggestions found.", "NOT_FOUND");
  }

  const now = new Date();
  const matchedIds = rows.map((r) => r.id);

  if (input.action === "reject") {
    await prisma.profileEvidence.updateMany({
      where: { userId, id: { in: matchedIds } },
      data: {
        status: "rejected",
        rejectedAt: now,
        confirmedAt: null,
        verifiedAt: null,
      },
    });
    const updatedRows = await prisma.profileEvidence.findMany({
      where: { userId, id: { in: matchedIds } },
      include: { document: { select: { fileName: true } } },
    });
    const currentProfile = await getProfileForUser(userId);
    return {
      evidences: updatedRows.map(toEvidenceDto),
      profile: currentProfile,
    };
  }

  const profile = await getProfileForUser(userId);
  const workingProfile: CandidateProfileDto = {
    ...profile,
    skills: [...profile.skills],
    languages: [...profile.languages],
    certifications: [...profile.certifications],
    achievements: [...profile.achievements],
    educationRecords: [...profile.educationRecords],
    experienceRecords: [...profile.experienceRecords],
    projectRecords: [...profile.projectRecords],
  };
  const nowIso = now.toISOString();
  const nextFieldMetadata: Record<string, ProfileFieldMetadata> = {
    ...profile.fieldMetadata,
  };
  const profileUpdateData: Record<string, unknown> = {};

  for (const row of rows) {
    const val = safeJsonParse<Record<string, unknown>>(row.valueJson, {});
    applyEvidenceMutationToProfileDraft({
      category: row.category,
      nextVal: val,
      documentId: row.documentId ?? null,
      nowIso,
      workingProfile,
      nextFieldMetadata,
      profileUpdateData,
    });
  }

  profileUpdateData.fieldMetadataJson = JSON.stringify(nextFieldMetadata);

  await prisma.$transaction([
    prisma.profileEvidence.updateMany({
      where: { userId, id: { in: matchedIds } },
      data: {
        status: "user_confirmed",
        confirmedAt: now,
        rejectedAt: null,
        verifiedAt: null, // Explicitly preserved null upon student confirmation
        conflictWithJson: null,
      },
    }),
    prisma.candidateProfile.update({
      where: { userId },
      data: profileUpdateData,
    }),
  ]);

  const updatedRows = await prisma.profileEvidence.findMany({
    where: { userId, id: { in: matchedIds } },
    include: { document: { select: { fileName: true } } },
  });
  const updatedProfile = await getProfileForUser(userId);
  return {
    evidences: updatedRows.map(toEvidenceDto),
    profile: updatedProfile,
  };
}
