import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  uploadedDocument: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  profileEvidence: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  candidateProfile: {
    update: vi.fn(),
  },
  $transaction: vi.fn(),
}));

const mockProfileService = vi.hoisted(() => ({
  getProfileForUser: vi.fn(),
  normalizeStringList: vi.fn((items: string[]) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const i of items) {
      const t = String(i).trim();
      if (t && !seen.has(t.toLowerCase())) {
        seen.add(t.toLowerCase());
        out.push(t);
      }
    }
    return out;
  }),
}));

const mockAiClient = vi.hoisted(() => ({
  extractDocumentProfile: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/services/profile-service", () => mockProfileService);
vi.mock("@/lib/ai-client", () => mockAiClient);

import {
  MAX_UPLOAD_BYTES,
  computeExperienceYearsFromRecords,
  deleteDocumentForUser,
  getDocumentForUser,
  reviewProfileEvidence,
  uploadAndExtractDocumentForUser,
  validateDocumentFile,
} from "@/lib/services/document-service";

const BASE_PROFILE = {
  userId: "user_1",
  name: "Selam",
  email: "selam@example.com",
  graduationYear: 2027,
  educationLevel: "Undergraduate",
  targetRole: "Backend Intern",
  location: "Addis Ababa",
  skills: ["Python"],
  githubUrl: null,
  linkedinUrl: null,
  cvFileName: null,
  cvText: "",
  experienceYears: null,
  workAuthorizations: [],
  languages: [],
  certifications: [],
  educationRecords: [],
  experienceRecords: [],
  projectRecords: [],
  achievements: [],
  fieldMetadata: {
    graduation_year: {
      verification_status: "user_provided",
      updated_at: "2026-12-01T00:00:00.000Z",
    },
  },
  updatedAt: "2026-12-01T00:00:00.000Z",
};

describe("document-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DOCUMENT_STORAGE_DIR = path.join(os.tmpdir(), "opp_hub_test_docs");
  });

  it("validates PDF/DOCX magic bytes and rejects spoofed extensions or oversized uploads", () => {
    expect(() => validateDocumentFile(new Uint8Array([]), "a.pdf")).toThrow(
      /empty/i
    );

    const fakePdf = new TextEncoder().encode("not a pdf");
    expect(() => validateDocumentFile(fakePdf, "resume.pdf")).toThrow(
      /signature/i
    );

    const realPdfPrefix = new TextEncoder().encode("%PDF-1.7\ncontent");
    expect(() => validateDocumentFile(realPdfPrefix, "resume.docx")).toThrow(
      /does not match/i
    );
    expect(validateDocumentFile(realPdfPrefix, "cv.pdf").fileType).toBe("pdf");

    const huge = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    huge[0] = 0x25;
    huge[1] = 0x50;
    huge[2] = 0x44;
    huge[3] = 0x46;
    huge[4] = 0x2d;
    expect(() => validateDocumentFile(huge, "huge.pdf")).toThrow(/10 MB/i);
  });

  it("deduplicates identical document hashes without calling FastAPI twice", async () => {
    mockProfileService.getProfileForUser.mockResolvedValue(BASE_PROFILE);
    mockPrisma.uploadedDocument.findFirst.mockResolvedValue({
      id: "doc_existing",
      userId: "user_1",
      fileName: "cv.pdf",
      mimeType: "application/pdf",
      documentKind: "cv",
      byteSize: 16,
      sha256Hash: "abc",
      pageCount: 1,
      extractionStatus: "completed",
      extractionError: null,
      extractionModel: "gemini-2.5-flash",
      schemaVersion: "cv-extract-v1",
      warningsJson: "[]",
      createdAt: new Date("2026-12-05T10:00:00.000Z"),
      updatedAt: new Date("2026-12-05T10:00:00.000Z"),
      evidences: [],
    });

    const pdfBytes = new TextEncoder().encode("%PDF-1.7\nsample");
    const result = await uploadAndExtractDocumentForUser("user_1", {
      buffer: pdfBytes,
      filename: "cv.pdf",
    });

    expect(result.deduplicated).toBe(true);
    expect(mockAiClient.extractDocumentProfile).not.toHaveBeenCalled();
  });

  it("stores document privately, extracts suggestions with conflict flags, and never sets verifiedAt", async () => {
    mockProfileService.getProfileForUser.mockResolvedValue(BASE_PROFILE);
    mockPrisma.uploadedDocument.findFirst.mockResolvedValue(null);
    mockPrisma.uploadedDocument.create.mockResolvedValue({ id: "doc_new" });
    mockAiClient.extractDocumentProfile.mockResolvedValue({
      schema_version: "cv-extract-v1",
      extraction_model: "gemini-2.5-flash",
      document_kind: "cv",
      page_count: 1,
      extracted_text_chars: 250,
      ocr_used: false,
      warnings: [],
      graduation_year: {
        value: "2028", // Conflicts with profile graduationYear 2027
        evidence_snippet: "Class of 2028",
        page_number: 1,
        confidence: "high",
      },
      education_records: [],
      experience_records: [],
      project_records: [],
      skills: [
        {
          value: "TypeScript",
          evidence_snippet: "TypeScript & React",
          page_number: 1,
          confidence: "high",
        },
      ],
      languages: [],
      certifications: [],
      achievements: [],
      computed_total_experience_months: 0,
      computed_experience_years: 0,
    });

    const createdEvidences: unknown[] = [];
    mockPrisma.$transaction.mockImplementation(async (fnOrOps) => {
      const tx = {
        uploadedDocument: {
          update: vi.fn(async ({ data }) => ({
            id: "doc_new",
            userId: "user_1",
            fileName: "selam.pdf",
            mimeType: "application/pdf",
            documentKind: "cv",
            byteSize: 20,
            sha256Hash: "h1",
            ...data,
            createdAt: new Date("2026-12-05T10:00:00.000Z"),
            updatedAt: new Date("2026-12-05T10:00:00.000Z"),
          })),
        },
        profileEvidence: {
          create: vi.fn(async ({ data }) => {
            const row = {
              id: `ev_${createdEvidences.length + 1}`,
              ...data,
              verifiedAt: null,
            };
            createdEvidences.push(row);
            return row;
          }),
          createMany: vi.fn(async ({ data }) => {
            for (const item of data) {
              createdEvidences.push({
                id: `ev_${createdEvidences.length + 1}`,
                ...item,
                verifiedAt: null,
              });
            }
            return { count: data.length };
          }),
          findMany: vi.fn(async () => createdEvidences),
        },
        candidateProfile: {
          update: vi.fn(async () => ({})),
        },
      };
      return fnOrOps(tx);
    });

    const pdfBytes = new TextEncoder().encode("%PDF-1.7\nClass of 2028");
    const res = await uploadAndExtractDocumentForUser("user_1", {
      buffer: pdfBytes,
      filename: "selam.pdf",
    });

    expect(res.deduplicated).toBe(false);
    expect(res.evidences).toHaveLength(2);
    const gradEv = res.evidences.find((e) => e.category === "graduation_year");
    expect(gradEv?.status).toBe("document_extracted");
    expect(gradEv?.verifiedAt).toBeNull();
    expect(gradEv?.conflict?.hasConflict).toBe(true);
    expect(gradEv?.conflict?.currentValue).toBe("2027");
    expect(gradEv?.conflict?.suggestedValue).toBe("2028");

    // Clean up test storage file
    await fs.rm(process.env.DOCUMENT_STORAGE_DIR!, { recursive: true, force: true });
  });

  it("enforces user ownership on document read, delete, and evidence review", async () => {
    mockPrisma.uploadedDocument.findFirst.mockResolvedValue(null);
    await expect(getDocumentForUser("user_b", "doc_owned_by_a")).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
    await expect(deleteDocumentForUser("user_b", "doc_owned_by_a")).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });

    mockPrisma.profileEvidence.findFirst.mockResolvedValue(null);
    await expect(
      reviewProfileEvidence("user_b", "ev_owned_by_a", { action: "confirm" })
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("sets user_confirmed and confirmedAt on confirm while strictly leaving verifiedAt null", async () => {
    mockProfileService.getProfileForUser.mockResolvedValue(BASE_PROFILE);
    mockPrisma.profileEvidence.findFirst.mockResolvedValue({
      id: "ev_proj",
      userId: "user_1",
      documentId: "doc_1",
      category: "project",
      attributeKey: "project:opportunityhub",
      displayLabel: "OpportunityHub",
      valueJson: JSON.stringify({
        name: "OpportunityHub",
        url: "https://github.com/chera/OpportunityHub",
        technologies: ["Next.js", "FastAPI"],
        evidence_snippet: "OpportunityHub project",
        page_number: 1,
        confidence: "high",
      }),
      status: "document_extracted",
      document: { fileName: "selam.pdf" },
    });

    mockPrisma.$transaction.mockImplementation(async (ops: Promise<unknown>[]) =>
      Promise.all(ops)
    );
    mockPrisma.profileEvidence.update.mockImplementation(async ({ data }) => ({
      id: "ev_proj",
      userId: "user_1",
      documentId: "doc_1",
      category: "project",
      attributeKey: "project:opportunityhub",
      displayLabel: data.displayLabel,
      valueJson: data.valueJson,
      status: data.status,
      pageNumber: 1,
      evidenceSnippet: "OpportunityHub project",
      confidence: 0.9,
      confidenceLabel: "high",
      extractionModel: "gemini-2.5-flash",
      schemaVersion: "cv-extract-v1",
      extractedAt: new Date("2026-12-05T10:00:00.000Z"),
      confirmedAt: data.confirmedAt,
      rejectedAt: data.rejectedAt,
      verifiedAt: data.verifiedAt,
      verificationMethod: null,
      verifier: null,
      conflictWithJson: null,
      document: { fileName: "selam.pdf" },
    }));
    mockPrisma.candidateProfile.update.mockResolvedValue({});

    const reviewed = await reviewProfileEvidence("user_1", "ev_proj", {
      action: "confirm",
    });

    expect(reviewed.evidence.status).toBe("user_confirmed");
    expect(reviewed.evidence.confirmedAt).toBeTruthy();
    expect(reviewed.evidence.verifiedAt).toBeNull();

    // Confirming a ProjectRecord must NEVER mutate experienceYears!
    const updateCall = mockPrisma.candidateProfile.update.mock.calls[0][0];
    expect(updateCall.data.experienceYears).toBeUndefined();
    expect(JSON.parse(updateCall.data.projectRecordsJson)).toHaveLength(1);
    expect(JSON.parse(updateCall.data.fieldMetadataJson).project_records.verification_status).toBe(
      "user_confirmed"
    );
    expect(JSON.parse(updateCall.data.fieldMetadataJson).project_records.verified_at).toBeNull();
  });

  it("reject action sets status=rejected without touching CandidateProfile", async () => {
    mockProfileService.getProfileForUser.mockResolvedValue(BASE_PROFILE);
    mockPrisma.profileEvidence.findFirst.mockResolvedValue({
      id: "ev_sk",
      userId: "user_1",
      documentId: "doc_1",
      category: "skill",
      attributeKey: "skill:rust",
      displayLabel: "Rust",
      valueJson: JSON.stringify({ name: "Rust" }),
      status: "document_extracted",
      document: { fileName: "selam.pdf" },
    });
    mockPrisma.profileEvidence.update.mockImplementation(async ({ data }) => ({
      id: "ev_sk",
      userId: "user_1",
      documentId: "doc_1",
      category: "skill",
      attributeKey: "skill:rust",
      displayLabel: "Rust",
      valueJson: JSON.stringify({ name: "Rust" }),
      status: data.status,
      pageNumber: 1,
      evidenceSnippet: "",
      confidence: 0.4,
      confidenceLabel: "low",
      extractionModel: "gemini-2.5-flash",
      schemaVersion: "cv-extract-v1",
      extractedAt: new Date("2026-12-05T10:00:00.000Z"),
      confirmedAt: null,
      rejectedAt: data.rejectedAt,
      verifiedAt: null,
      verificationMethod: null,
      verifier: null,
      conflictWithJson: null,
      document: { fileName: "selam.pdf" },
    }));

    const rejected = await reviewProfileEvidence("user_1", "ev_sk", {
      action: "reject",
    });
    expect(rejected.evidence.status).toBe("rejected");
    expect(rejected.evidence.rejectedAt).toBeTruthy();
    expect(mockPrisma.candidateProfile.update).not.toHaveBeenCalled();
  });

  it("computes experience years deterministically from overlapping records excluding volunteer", () => {
    const yrs = computeExperienceYearsFromRecords(
      [
        {
          role: "Intern",
          organization: "A",
          experience_type: "internship",
          start_date: "2025-01",
          end_date: "2025-06",
          is_current: false,
          evidence_snippet: "",
          confidence: "high",
        },
        {
          role: "Researcher",
          organization: "B",
          experience_type: "research",
          start_date: "2025-04",
          end_date: "2025-09",
          is_current: false,
          evidence_snippet: "",
          confidence: "high",
        },
        {
          role: "Volunteer",
          organization: "Club",
          experience_type: "volunteer",
          start_date: "2024-01",
          end_date: "2024-12",
          is_current: false,
          evidence_snippet: "",
          confidence: "high",
        },
      ],
      new Date("2026-12-05T00:00:00.000Z")
    );
    expect(yrs).toBe(0.75);
  });
});
