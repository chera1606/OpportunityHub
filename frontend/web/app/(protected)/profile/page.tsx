import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { listDocumentsAndEvidenceForUser } from "@/lib/services/document-service";
import { getProfileForUser } from "@/lib/services/profile-service";
import { ProfileWorkspace } from "@/components/profile-workspace";

export default async function ProfilePage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const [profile, docCenter] = await Promise.all([
    getProfileForUser(session.user.id),
    listDocumentsAndEvidenceForUser(session.user.id),
  ]);

  return (
    <div className="max-w-4xl mx-auto">
      <ProfileWorkspace
        initialProfile={profile}
        initialDocuments={docCenter.documents}
        initialEvidences={docCenter.evidences}
      />
    </div>
  );
}
