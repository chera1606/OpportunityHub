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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CandidateProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CandidateProfile" ("createdAt", "cvFileName", "cvText", "educationLevel", "githubUrl", "graduationYear", "id", "linkedinUrl", "skillsJson", "targetRole", "updatedAt", "userId") SELECT "createdAt", "cvFileName", "cvText", "educationLevel", "githubUrl", "graduationYear", "id", "linkedinUrl", "skillsJson", "targetRole", "updatedAt", "userId" FROM "CandidateProfile";
DROP TABLE "CandidateProfile";
ALTER TABLE "new_CandidateProfile" RENAME TO "CandidateProfile";
CREATE UNIQUE INDEX "CandidateProfile_userId_key" ON "CandidateProfile"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
