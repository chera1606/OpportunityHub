-- CreateTable
CREATE TABLE "UploadedDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "documentKind" TEXT NOT NULL DEFAULT 'cv',
    "byteSize" INTEGER NOT NULL,
    "sha256Hash" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "pageCount" INTEGER NOT NULL DEFAULT 1,
    "extractionStatus" TEXT NOT NULL DEFAULT 'pending',
    "extractionError" TEXT,
    "extractionModel" TEXT,
    "schemaVersion" TEXT NOT NULL DEFAULT 'cv-extract-v1',
    "warningsJson" TEXT NOT NULL DEFAULT '[]',
    "extractedSummaryJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "UploadedDocument_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProfileEvidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "documentId" TEXT,
    "category" TEXT NOT NULL,
    "attributeKey" TEXT NOT NULL,
    "displayLabel" TEXT NOT NULL,
    "valueJson" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'document_extracted',
    "pageNumber" INTEGER,
    "evidenceSnippet" TEXT NOT NULL DEFAULT '',
    "confidence" REAL,
    "confidenceLabel" TEXT,
    "extractionModel" TEXT,
    "schemaVersion" TEXT NOT NULL DEFAULT 'cv-extract-v1',
    "extractedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" DATETIME,
    "rejectedAt" DATETIME,
    "verifiedAt" DATETIME,
    "verificationMethod" TEXT,
    "verifier" TEXT,
    "conflictWithJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ProfileEvidence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProfileEvidence_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "UploadedDocument" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CandidateProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "graduationYear" INTEGER NOT NULL DEFAULT 2027,
    "educationLevel" TEXT NOT NULL DEFAULT 'Undergraduate',
    "targetRole" TEXT NOT NULL DEFAULT '',
    "location" TEXT NOT NULL DEFAULT '',
    "skillsJson" TEXT NOT NULL DEFAULT '[]',
    "githubUrl" TEXT,
    "linkedinUrl" TEXT,
    "cvFileName" TEXT,
    "cvText" TEXT NOT NULL DEFAULT '',
    "experienceYears" REAL,
    "workAuthorizationsJson" TEXT NOT NULL DEFAULT '[]',
    "languagesJson" TEXT NOT NULL DEFAULT '[]',
    "certificationsJson" TEXT NOT NULL DEFAULT '[]',
    "educationRecordsJson" TEXT NOT NULL DEFAULT '[]',
    "experienceRecordsJson" TEXT NOT NULL DEFAULT '[]',
    "projectRecordsJson" TEXT NOT NULL DEFAULT '[]',
    "achievementRecordsJson" TEXT NOT NULL DEFAULT '[]',
    "fieldMetadataJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CandidateProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CandidateProfile" ("certificationsJson", "createdAt", "cvFileName", "cvText", "educationLevel", "experienceYears", "fieldMetadataJson", "githubUrl", "graduationYear", "id", "languagesJson", "linkedinUrl", "location", "skillsJson", "targetRole", "updatedAt", "userId", "workAuthorizationsJson") SELECT "certificationsJson", "createdAt", "cvFileName", "cvText", "educationLevel", "experienceYears", "fieldMetadataJson", "githubUrl", "graduationYear", "id", "languagesJson", "linkedinUrl", "location", "skillsJson", "targetRole", "updatedAt", "userId", "workAuthorizationsJson" FROM "CandidateProfile";
DROP TABLE "CandidateProfile";
ALTER TABLE "new_CandidateProfile" RENAME TO "CandidateProfile";
CREATE UNIQUE INDEX "CandidateProfile_userId_key" ON "CandidateProfile"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "UploadedDocument_userId_createdAt_idx" ON "UploadedDocument"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "UploadedDocument_userId_sha256Hash_idx" ON "UploadedDocument"("userId", "sha256Hash");

-- CreateIndex
CREATE INDEX "ProfileEvidence_userId_category_status_idx" ON "ProfileEvidence"("userId", "category", "status");

-- CreateIndex
CREATE INDEX "ProfileEvidence_userId_documentId_idx" ON "ProfileEvidence"("userId", "documentId");
