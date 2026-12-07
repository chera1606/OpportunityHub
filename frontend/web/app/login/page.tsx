import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = {
  title: "Sign In · OpportunityHub",
};

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-[var(--canvas)] text-[var(--ink)]">
      <Link
        href="/"
        className="mb-6 flex items-center gap-2 text-lg font-semibold tracking-tight text-[var(--ink)]"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--accent)] text-xs font-bold text-[var(--accent-fg)]">
          OH
        </span>
        OpportunityHub
      </Link>
      <AuthForm />
    </div>
  );
}
