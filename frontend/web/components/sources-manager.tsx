"use client";

import { useState, type FormEvent } from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import type { JobSourceDto } from "@/lib/services/source-service";

const SOURCE_DESCRIPTIONS: Record<string, string> = {
  remotive: "Curated remote tech, design, marketing, and product postings.",
  arbeitnow: "International tech and non-tech roles via public job board API.",
  themuse: "Entry-level, internship, and early-career postings via The Muse API.",
  remoteok: "Remote global postings across engineering, product, and digital roles.",
};

export function SourcesManager({
  initialSources,
}: {
  initialSources: JobSourceDto[];
}) {
  const [sources, setSources] = useState<JobSourceDto[]>(initialSources);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [kind, setKind] = useState<"rss" | "telegram" | "webpage">("rss");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const builtinSources = sources.filter((src) => src.kind === "builtin");
  const customSources = sources.filter((src) => src.kind !== "builtin");

  async function handleToggle(source: JobSourceDto) {
    setBusyId(source.id);
    setError(null);
    try {
      const data = await apiFetch<{ source: JobSourceDto }>(
        `/api/sources/${encodeURIComponent(source.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ enabled: !source.enabled }),
        }
      );
      setSources((prev) =>
        prev.map((item) => (item.id === source.id ? data.source : item))
      );
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : "Could not update source."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await apiFetch(`/api/sources/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setSources((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : "Could not remove source."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiFetch<{ source: JobSourceDto }>("/api/sources", {
        method: "POST",
        body: JSON.stringify({ name, url, kind }),
      });
      setSources((prev) => [...prev, data.source]);
      setName("");
      setUrl("");
    } catch (err) {
      setError(
        err instanceof BrowserApiError ? err.message : "Could not add custom source."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">
          Trusted Job Sources
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose which public job boards and custom RSS feeds OpportunityHub collects from
          when running live discovery for your profile.
        </p>

        {error ? (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {builtinSources.map((src) => (
            <div
              key={src.id}
              className="rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${src.enabled ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                  />
                  <h2 className="text-sm font-semibold text-slate-900">{src.name}</h2>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {SOURCE_DESCRIPTIONS[src.key] ?? src.url}
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-slate-400 truncate max-w-[260px]">
                  {src.url}
                </p>
              </div>

              <button
                type="button"
                disabled={busyId === src.id}
                onClick={() => handleToggle(src)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${src.enabled
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                    : "bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200"
                  }`}
              >
                {src.enabled ? "Enabled" : "Disabled"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Custom Websites, Telegram Channels &amp; RSS Feeds
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Add university career RSS feeds, NGO boards, or public Telegram channels (for
            example <span className="font-mono">https://t.me/freelance_ethio</span>).
            To inspect a single LinkedIn post, paste its text on the Discover page.
          </p>
        </div>

        <form onSubmit={handleAddCustom} className="grid gap-3 sm:grid-cols-[1fr_2fr_160px_auto]">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Source Name (e.g. Afriwork Telegram)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://t.me/freelance_ethio or https://example.com/feed.xml"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <select
            value={kind}
            onChange={(e) =>
              setKind(e.target.value as "rss" | "telegram" | "webpage")
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          >
            <option value="rss">RSS / Atom</option>
            <option value="telegram">Telegram Channel</option>
            <option value="webpage">Webpage</option>
          </select>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitting ? "Adding..." : "Add Source"}
          </button>
        </form>

        {customSources.length === 0 ? (
          <p className="text-xs text-slate-500">
            No custom feeds added yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {customSources.map((src) => (
              <div
                key={src.id}
                className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900">{src.name}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] uppercase text-slate-600">
                      {src.kind}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-slate-500">{src.url}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === src.id}
                    onClick={() => handleToggle(src)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${src.enabled
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                  >
                    {src.enabled ? "Enabled" : "Disabled"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === src.id}
                    onClick={() => handleDelete(src.id)}
                    className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
