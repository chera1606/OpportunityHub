import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  isGmailOAuthConfigured,
  listEmailAccountsForUser,
} from "@/lib/services/email-account-service";
import {
  CommandCenterClient,
  type CommandCenterSummary,
} from "@/components/command-center/command-center-client";

export const metadata: Metadata = {
  title: "Command Center · OpportunityHub",
};

export default async function CommandCenterPage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const [accounts, savedOpportunities] = await Promise.all([
    listEmailAccountsForUser(session.user.id),
    prisma.savedOpportunity.findMany({
      where: { userId: session.user.id },
      select: {
        status: true,
        outcomeStage: true,
      },
    }),
  ]);

  const summary: CommandCenterSummary = {
    totalSaved: savedOpportunities.length,
    activeApplications: savedOpportunities.filter(
      (item) => item.status === "Submitted" && item.outcomeStage !== "Rejected"
    ).length,
    interviewingCount: savedOpportunities.filter(
      (item) => item.outcomeStage === "Interviewing"
    ).length,
    offersCount: savedOpportunities.filter(
      (item) => item.outcomeStage === "Offer"
    ).length,
    rejectedCount: savedOpportunities.filter(
      (item) => item.outcomeStage === "Rejected"
    ).length,
  };

  return (
    <CommandCenterClient
      initialAccounts={accounts}
      gmailConfigured={isGmailOAuthConfigured()}
      summary={summary}
    />
  );
}
