import { redirect } from "next/navigation";

export default async function CommandCenterRedirectPage({
  searchParams,
}: {
  searchParams?: Promise<{ connected?: string; oauth_error?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const qs = new URLSearchParams({ tab: "preferences" });
  if (params.connected) qs.set("connected", params.connected);
  if (params.oauth_error) qs.set("oauth_error", params.oauth_error);
  redirect(`/profile?${qs.toString()}`);
}
