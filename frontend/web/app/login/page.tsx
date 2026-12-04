import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-slate-50">
      <Link
        href="/"
        className="mb-6 text-lg font-bold tracking-tight text-slate-900"
      >
        OpportunityHub
      </Link>
      <AuthForm />
    </div>
  );
}
