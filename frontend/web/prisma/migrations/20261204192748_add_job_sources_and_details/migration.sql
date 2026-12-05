-- AlterTable
ALTER TABLE "SavedOpportunity" ADD COLUMN "descriptionSummary" TEXT;
ALTER TABLE "SavedOpportunity" ADD COLUMN "sourceName" TEXT;

-- CreateTable
CREATE TABLE "JobSource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'rss',
    "url" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "JobSource_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "JobSource_userId_enabled_idx" ON "JobSource"("userId", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "JobSource_userId_key_key" ON "JobSource"("userId", "key");
