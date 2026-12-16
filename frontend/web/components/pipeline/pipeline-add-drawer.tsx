"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import {
  SUBMISSION_CHANNELS,
  type SubmissionChannel,
} from "@/lib/types/pipeline";
import {
  CHANNEL_LABELS,
  type SavedOpportunityItem,
} from "@/components/pipeline/pipeline-helpers";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import {
  FormField,
  UI_INPUT_CLASS,
  UI_SELECT_CLASS,
  UI_TEXTAREA_CLASS,
} from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";

export function PipelineAddDrawer({
  open,
  onClose,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  onAdded: (item: SavedOpportunityItem) => void;
}) {
  const [title, setTitle] = useState("");
  const [organization, setOrganization] = useState("");
  const [deadline, setDeadline] = useState("");
  const [channel, setChannel] = useState<SubmissionChannel>("web_form");
  const [sourceUrl, setSourceUrl] = useState("");
  const [appUrl, setAppUrl] = useState("");
  const [summary, setSummary] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch<{ item: SavedOpportunityItem }>(
        "/api/opportunities/saved",
        {
          method: "POST",
          body: JSON.stringify({
            title,
            organization,
            deadline: deadline.trim() || null,
            submissionChannel: channel,
            applicationUrl: appUrl.trim() || null,
            sourceUrl: sourceUrl.trim() || null,
            descriptionSummary: summary.trim() || null,
            sourceName: "manual",
            status: "Discovered",
            checklist: [
              { id: "step_cv", label: "Review CV against requirements", done: false },
              {
                id: "step_submit",
                label: "Submit application before deadline",
                done: false,
              },
            ],
          }),
        }
      );
      onAdded(data.item);
      setTitle("");
      setOrganization("");
      setDeadline("");
      setChannel("web_form");
      setSourceUrl("");
      setAppUrl("");
      setSummary("");
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof BrowserApiError
          ? err.message
          : "Could not add opportunity right now."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Add opportunity"
      subtitle="Track a posting manually or analyze a link first"
    >
      <div className="space-y-4">
        <InlineStatus
          variant="info"
          message="Have a raw LinkedIn or Telegram post? Let AI extract the deadline and requirements automatically."
          actionLabel="Paste link / post on Discover →"
          actionHref="/dashboard?tab=analyze"
        />

        {errorMsg ? <InlineStatus variant="error" message={errorMsg} /> : null}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <FormField label="Role title" htmlFor="add-opp-title" required>
            <input
              id="add-opp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Backend Engineering Intern"
              className={UI_INPUT_CLASS}
            />
          </FormField>

          <FormField label="Organization" htmlFor="add-opp-org" required>
            <input
              id="add-opp-org"
              type="text"
              required
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="e.g. Chapa Financial"
              className={UI_INPUT_CLASS}
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Deadline" htmlFor="add-opp-deadline">
              <input
                id="add-opp-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={UI_INPUT_CLASS}
              />
            </FormField>

            <FormField label="Submission channel" htmlFor="add-opp-channel">
              <select
                id="add-opp-channel"
                value={channel}
                onChange={(e) =>
                  setChannel(e.target.value as SubmissionChannel)
                }
                className={UI_SELECT_CLASS}
              >
                {SUBMISSION_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {CHANNEL_LABELS[ch]}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Posting URL (optional)" htmlFor="add-opp-source">
            <input
              id="add-opp-source"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className={UI_INPUT_CLASS}
            />
          </FormField>

          <FormField
            label="Application form URL or email (optional)"
            htmlFor="add-opp-app"
          >
            <input
              id="add-opp-app"
              type="text"
              value={appUrl}
              onChange={(e) => setAppUrl(e.target.value)}
              placeholder="https://... or mailto:jobs@..."
              className={UI_INPUT_CLASS}
            />
          </FormField>

          <FormField label="Summary / requirements (optional)" htmlFor="add-opp-summary">
            <textarea
              id="add-opp-summary"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Key skills or instructions..."
              className={UI_TEXTAREA_CLASS}
            />
          </FormField>

          <div className="flex items-center justify-between pt-2">
            <Link
              href="/dashboard"
              className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            >
              Browse matches instead →
            </Link>
            <Button
              type="submit"
              variant="primary"
              className="min-h-[44px] sm:min-h-[36px]"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save to pipeline"}
            </Button>
          </div>
        </form>
      </div>
    </Drawer>
  );
}
