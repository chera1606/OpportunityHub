"use client";

export interface OpportunityDetailData {
  title: string;
  organization: string;
  opportunityType?: string;
  location?: string;
  isRemote?: boolean;
  deadline?: string | null;
  deadlineStatus?: string;
  daysRemaining?: number;
  sourceUrl?: string | null;
  sourceName?: string | null;
  descriptionSummary?: string | null;
  mandatorySkills?: string[];
  matchedSkills?: string[];
  missingSkills?: string[];
  targetGraduationYears?: number[];
  fitScore?: number | null;
  eligibilityStatus?: string | null;
  reasoning?: string | null;
}

export function OpportunityDetailDrawer({
  item,
  onClose,
  isSaved = false,
  saving = false,
  onSave,
}: {
  item: OpportunityDetailData | null;
  onClose: () => void;
  isSaved?: boolean;
  saving?: boolean;
  onSave?: () => void;
}) {
  if (!item) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div className="h-full w-full max-w-xl bg-white shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="border-b border-slate-200 px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              {item.sourceName ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700">
                  Source: {item.sourceName}
                </span>
              ) : null}
              {item.opportunityType ? (
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium capitalize text-indigo-700">
                  {item.opportunityType}
                </span>
              ) : null}
              {item.isRemote !== undefined ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                  {item.isRemote ? "Remote" : item.location || "On-site"}
                </span>
              ) : null}
            </div>
            <h2 className="text-lg font-semibold text-slate-900">{item.title}</h2>
            <p className="text-sm text-slate-600">{item.organization}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm">
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-200 text-xs">
            <div>
              <p className="text-slate-500 font-medium">Deadline</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {item.deadline || "Not specified"}
                {item.deadlineStatus ? ` (${item.deadlineStatus})` : ""}
              </p>
            </div>
            <div>
              <p className="text-slate-500 font-medium">Location</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {item.location || (item.isRemote ? "Remote" : "Unspecified")}
              </p>
            </div>
            <div>
              <p className="text-slate-500 font-medium">Target Graduation</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {item.targetGraduationYears && item.targetGraduationYears.length > 0
                  ? item.targetGraduationYears.join(", ")
                  : "Any / Not restricted"}
              </p>
            </div>
            <div>
              <p className="text-slate-500 font-medium">Fit &amp; Eligibility</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {item.fitScore !== null && item.fitScore !== undefined
                  ? `${Math.round(item.fitScore * 100)}% match`
                  : "Unscored"}
                {item.eligibilityStatus ? ` - ${item.eligibilityStatus}` : ""}
              </p>
            </div>
          </div>

          {item.reasoning ? (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                AI Assessment Summary
              </h3>
              <p className="mt-1.5 leading-relaxed text-slate-800">
                {item.reasoning}
              </p>
            </div>
          ) : null}

          {item.mandatorySkills && item.mandatorySkills.length > 0 ? (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Mandatory Skills
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {item.mandatorySkills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {(item.matchedSkills && item.matchedSkills.length > 0) ||
          (item.missingSkills && item.missingSkills.length > 0) ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {item.matchedSkills && item.matchedSkills.length > 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-xs font-semibold text-emerald-800">
                    Matched Skills
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {item.matchedSkills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded bg-white px-2 py-0.5 text-xs text-emerald-800"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {item.missingSkills && item.missingSkills.length > 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs font-semibold text-amber-800">
                    Missing Skills
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {item.missingSkills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded bg-white px-2 py-0.5 text-xs text-amber-900"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Posting Details
            </h3>
            <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
              {item.descriptionSummary ||
                "No extended description stored for this posting. Use the original posting link below to read the full announcement."}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          {item.sourceUrl ? (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              Apply / Open Original Post
            </a>
          ) : (
            <span className="text-xs text-slate-500">No external URL attached</span>
          )}

          {onSave ? (
            <button
              type="button"
              disabled={isSaved || saving}
              onClick={onSave}
              className={`rounded-lg px-4 py-2 text-xs font-medium transition ${
                isSaved
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              }`}
            >
              {isSaved ? "Saved in Pipeline" : saving ? "Saving..." : "Save to Pipeline"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
