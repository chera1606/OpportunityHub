import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { listDocumentsAndEvidenceForUser } from "@/lib/services/document-service";
import {
  isGmailOAuthConfigured,
  listEmailAccountsForUser,
} from "@/lib/services/email-account-service";
import { getProfileForUser } from "@/lib/services/profile-service";
import { ProfileWorkspace } from "@/components/profile-workspace";
import { SkeletonRow } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Profile · OpportunityHub",
};

async function ProfileContent({
  searchParams,
}: {
  searchParams?: Promise<{
    returnTo?: string;
    connected?: string;
    oauth_error?: string;
  }>;
}) {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const resolvedParams = searchParams ? await searchParams : {};
  const returnTo =
    resolvedParams.returnTo &&
    resolvedParams.returnTo.startsWith("/") &&
    !resolvedParams.returnTo.startsWith("//")
      ? resolvedParams.returnTo
      : null;

  const [profile, docCenter, emailAccounts] = await Promise.all([
    getProfileForUser(session.user.id),
    listDocumentsAndEvidenceForUser(session.user.id),
    listEmailAccountsForUser(session.user.id),
  ]);

  return (
    <ProfileWorkspace
      initialProfile={profile}
      initialDocuments={docCenter.documents}
      initialEvidences={docCenter.evidences}
      returnTo={returnTo}
      initialEmailAccounts={emailAccounts}
      gmailConfigured={isGmailOAuthConfigured()}
      gmailConnectedEmail={resolvedParams.connected ?? null}
      gmailOauthError={resolvedParams.oauth_error ?? null}
      firstRun={!profile.targetRole.trim() || profile.skills.length === 0}
    />
  );
}

export default function ProfilePage({
  searchParams,
}: {
  searchParams?: Promise<{
    returnTo?: string;
    connected?: string;
    oauth_error?: string;
  }>;
}) {
  return (
    <div className="w-full max-w-6xl mx-auto">
      <Suspense fallback={<SkeletonRow />}>
        <ProfileContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
