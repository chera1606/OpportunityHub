-- AlterTable
ALTER TABLE "SavedOpportunity" ADD COLUMN "externalId" TEXT;
ALTER TABLE "SavedOpportunity" ADD COLUMN "lastOutcome" TEXT;
ALTER TABLE "SavedOpportunity" ADD COLUMN "opportunityId" TEXT;

-- CreateTable
CREATE TABLE "EligibilityAssessmentRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "externalId" TEXT,
    "sourceName" TEXT,
    "title" TEXT NOT NULL,
    "organization" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "fitScore" REAL NOT NULL,
    "completeness" TEXT NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 2,
    "engineVersion" TEXT NOT NULL DEFAULT 'eligibility-engine-v1.0',
    "profileSnapshotJson" TEXT NOT NULL,
    "eligibilityReportJson" TEXT NOT NULL,
    "fitReportJson" TEXT NOT NULL,
    "evaluatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EligibilityAssessmentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EligibilityOverrideEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "organization" TEXT NOT NULL DEFAULT '',
    "originalOutcome" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EligibilityOverrideEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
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
    "fieldMetadataJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CandidateProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CandidateProfile" ("createdAt", "cvFileName", "cvText", "educationLevel", "githubUrl", "graduationYear", "id", "linkedinUrl", "location", "skillsJson", "targetRole", "updatedAt", "userId") SELECT "createdAt", "cvFileName", "cvText", "educationLevel", "githubUrl", "graduationYear", "id", "linkedinUrl", "location", "skillsJson", "targetRole", "updatedAt", "userId" FROM "CandidateProfile";
DROP TABLE "CandidateProfile";
ALTER TABLE "new_CandidateProfile" RENAME TO "CandidateProfile";
CREATE UNIQUE INDEX "CandidateProfile_userId_key" ON "CandidateProfile"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "EligibilityAssessmentRecord_userId_opportunityId_evaluatedAt_idx" ON "EligibilityAssessmentRecord"("userId", "opportunityId", "evaluatedAt");

-- CreateIndex
CREATE INDEX "EligibilityAssessmentRecord_userId_evaluatedAt_idx" ON "EligibilityAssessmentRecord"("userId", "evaluatedAt");

-- CreateIndex
CREATE INDEX "EligibilityOverrideEvent_userId_opportunityId_createdAt_idx" ON "EligibilityOverrideEvent"("userId", "opportunityId", "createdAt");
