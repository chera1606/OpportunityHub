-- CreateTable
CREATE TABLE "EmailAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'gmail',
    "providerAccountId" TEXT NOT NULL,
    "emailAddress" TEXT NOT NULL,
    "encryptedAccessToken" TEXT NOT NULL,
    "encryptedRefreshToken" TEXT,
    "tokenExpiresAt" DATETIME,
    "scopes" TEXT NOT NULL DEFAULT '',
    "syncCursor" TEXT,
    "lastSyncedAt" DATETIME,
    "lastSyncError" TEXT,
    "connectionStatus" TEXT NOT NULL DEFAULT 'connected',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EmailAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "EmailAccount_userId_connectionStatus_idx" ON "EmailAccount"("userId", "connectionStatus");

-- CreateIndex
CREATE UNIQUE INDEX "EmailAccount_userId_provider_emailAddress_key" ON "EmailAccount"("userId", "provider", "emailAddress");
