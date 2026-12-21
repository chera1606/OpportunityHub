import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { sanitizeReturnTo } from "@/lib/auth/auth-validation";
import { getSocialProviders } from "@/lib/auth/social-providers";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in or create your OpportunityHub account to check eligibility and track applications.",
};

interface LoginSearchParams {
  mode?: string;
  returnTo?: string;
  oauth_error?: string;
  provider?: string;
  reason?: string;
}

async function LoginGate({
  searchParams,
}: {
  searchParams: Promise<LoginSearchParams>;
}) {
  const params = await searchParams;
  const safeReturnTo = sanitizeReturnTo(params.returnTo);

  let session = null;
  try {
    session = await getServerCookieSession();
  } catch {
    session = null;
  }
  if (session?.user) {
    redirect(safeReturnTo);
  }

  const initialMode =
    params.mode === "register" || params.mode === "signup"
      ? "register"
      : "login";

  const socialProviders = getSocialProviders();

  return (
    <AuthForm
      initialMode={initialMode}
      returnTo={safeReturnTo}
      oauthError={params.oauth_error}
      oauthProvider={params.provider || "Google"}
      sessionExpired={params.reason === "expired"}
      socialProviders={socialProviders}
    />
  );
}

function LoginLoadingShell() {
  return (
    <div className="min-h-[100svh] flex items-center justify-center bg-[var(--canvas)] text-sm text-[var(--ink-muted)]">
      Loading sign in...
    </div>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<LoginSearchParams>;
}) {
  return (
    <Suspense fallback={<LoginLoadingShell />}>
      <LoginGate searchParams={searchParams} />
    </Suspense>
  );
}
