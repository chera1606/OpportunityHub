-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SavedOpportunity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "organization" TEXT NOT NULL,
    "opportunityType" TEXT NOT NULL DEFAULT 'Internship',
    "deadline" TEXT,
    "sourceUrl" TEXT,
    "sourceName" TEXT,
    "descriptionSummary" TEXT,
    "fitScore" REAL,
    "eligibilityStatus" TEXT,
    "rationale" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Discovered',
    "notes" TEXT NOT NULL DEFAULT '',
    "applicationUrl" TEXT,
    "submissionChannel" TEXT NOT NULL DEFAULT 'web_form',
    "submittedAt" DATETIME,
    "outcomeStage" TEXT NOT NULL DEFAULT 'Pending',
    "checklistJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SavedOpportunity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SavedOpportunity" ("createdAt", "deadline", "descriptionSummary", "eligibilityStatus", "fitScore", "id", "notes", "opportunityType", "organization", "rationale", "sourceName", "sourceUrl", "status", "title", "updatedAt", "userId") SELECT "createdAt", "deadline", "descriptionSummary", "eligibilityStatus", "fitScore", "id", "notes", "opportunityType", "organization", "rationale", "sourceName", "sourceUrl", "status", "title", "updatedAt", "userId" FROM "SavedOpportunity";
DROP TABLE "SavedOpportunity";
ALTER TABLE "new_SavedOpportunity" RENAME TO "SavedOpportunity";
CREATE INDEX "SavedOpportunity_userId_status_idx" ON "SavedOpportunity"("userId", "status");
CREATE UNIQUE INDEX "SavedOpportunity_userId_title_organization_key" ON "SavedOpportunity"("userId", "title", "organization");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
