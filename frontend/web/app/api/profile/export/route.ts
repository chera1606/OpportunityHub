import { NextResponse } from "next/server";
import { errorResponse, requireAuth } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { listDocumentsAndEvidenceForUser } from "@/lib/services/document-service";
import { listEmailAccountsForUser } from "@/lib/services/email-account-service";
import { listSavedOpportunities } from "@/lib/services/opportunity-service";
import { getProfileForUser } from "@/lib/services/profile-service";
import { listSourcesForUser } from "@/lib/services/source-service";

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const userId = session.user.id;

    const [profile, savedOpportunities, sources, documentsCenter, emailAccounts, chatSessions] =
      await Promise.all([
        getProfileForUser(userId),
        listSavedOpportunities(userId, undefined, { limit: 500, offset: 0 }),
        listSourcesForUser(userId),
        listDocumentsAndEvidenceForUser(userId),
        listEmailAccountsForUser(userId),
        prisma.chatSession.findMany({
          where: { userId },
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            title: true,
            turnCount: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
      ]);

    return NextResponse.json({
      exportedAt: new Date().toISOString(),
      user: session.user,
      profile,
      savedOpportunities,
      sources,
      documents: documentsCenter.documents,
      evidences: documentsCenter.evidences,
      emailAccounts,
      chatSessions,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
