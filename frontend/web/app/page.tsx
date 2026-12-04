import Link from "next/link";

const highlights = [
  {
    title: "Profile-Driven Job Collector",
    description:
      "Expands your skills and target role to pull live postings from Remotive, Arbeitnow, and custom RSS feeds.",
  },
  {
    title: "Auditable Eligibility Agent",
    description:
      "Verifies deadlines and mandatory criteria deterministically before recommending any role.",
  },
  {
    title: "Multi-Turn Career Chat",
    description:
      "Ask follow-up questions and inspect tool execution traces in real time.",
  },
  {
    title: "Application Pipeline Tracker",
    description:
      "Track saved opportunities from Discovered to Ready to Submitted in one place.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight">OpportunityHub</span>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign In
            </Link>
            <Link
              href="/dashboard"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Open Workspace
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto px-6 py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            AI Career Intelligence
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-900">
            Discover opportunities verified against your real profile.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            OpportunityHub pairs semantic job discovery and deterministic deadline checks
            with an interactive career advisor and personal application pipeline.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Get Started
            </Link>
            <Link
              href="/dashboard"
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2">
          {highlights.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <h2 className="text-base font-semibold text-slate-900">{item.title}</h2>
              <p className="mt-2 text-sm text-slate-600">{item.description}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
