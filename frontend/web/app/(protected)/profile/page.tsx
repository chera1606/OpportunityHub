import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { getProfileForUser } from "@/lib/services/profile-service";
import { ProfileForm } from "@/components/profile-form";

export default async function ProfilePage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const profile = await getProfileForUser(session.user.id);

  return (
    <div className="max-w-3xl mx-auto">
      <ProfileForm initialProfile={profile} />
    </div>
  );
}
