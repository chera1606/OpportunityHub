import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
    prisma: PrismaClient | undefined;
    sqlitePragmasApplied: boolean | undefined;
};

function isPrismaClientCurrent(client: PrismaClient | undefined): client is PrismaClient {
    if (!client) return false;
    const candidate = client as unknown as Record<string, unknown>;
    return (
        "uploadedDocument" in candidate &&
        "profileEvidence" in candidate &&
        "eligibilityAssessmentRecord" in candidate &&
        "eligibilityOverrideEvent" in candidate
    );
}

export const prisma = isPrismaClientCurrent(globalForPrisma.prisma)
    ? globalForPrisma.prisma
    : new PrismaClient({
          log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
      });

if (
    !globalForPrisma.sqlitePragmasApplied &&
    process.env.DATABASE_URL?.startsWith("file:")
) {
    globalForPrisma.sqlitePragmasApplied = true;
    void prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;").catch(() => {});
    void prisma.$queryRawUnsafe("PRAGMA synchronous = NORMAL;").catch(() => {});
    void prisma.$queryRawUnsafe("PRAGMA temp_store = MEMORY;").catch(() => {});
    void prisma.$queryRawUnsafe("PRAGMA cache_size = -16000;").catch(() => {});
    void prisma.$queryRawUnsafe("PRAGMA busy_timeout = 5000;").catch(() => {});
}

if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = prisma;
}