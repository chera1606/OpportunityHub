"use client";

import { useState } from "react";
import { formatDateDisplay } from "@/lib/deadline-utils";
import {
  OUTCOME_STAGES,
  SUBMISSION_CHANNELS,
  type OutcomeStage,
  type SubmissionChannel,
} from "@/lib/types/pipeline";
import {
  CHANNEL_LABELS,
  type SavedOpportunityItem,
} from "@/components/pipeline/pipeline-helpers";
import { Button } from "@/components/ui/button";
import {
  FormField,
  UI_INPUT_CLASS,
  UI_SELECT_CLASS,
  UI_TEXTAREA_CLASS,
} from "@/components/ui/form-field";
import { Section } from "@/components/ui/section";

export function PipelineChecklistNotes({
  item,
  busy = false,
  onPatch,
}: {
  item: SavedOpportunityItem;
  busy?: boolean;
  onPatch: (
    id: string,
    payload: Record<string, unknown>,
    fallbackMessage: string,
    toastMessage?: string
  ) => Promise<SavedOpportunityItem | null>;
}) {
  const [stepDraft, setStepDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState(item.notes ?? "");
  const [deadlineDraft, setDeadlineDraft] = useState(
    item.deadline ? item.deadline.slice(0, 10) : ""
  );
  const [channelDraft, setChannelDraft] = useState<SubmissionChannel>(
    (item.submissionChannel as SubmissionChannel) || "web_form"
  );
  const [appUrlDraft, setAppUrlDraft] = useState(item.applicationUrl ?? "");

  async function toggleStep(stepId: string) {
    const next = item.checklist.map((step) =>
      step.id === stepId ? { ...step, done: !step.done } : step
    );
    await onPatch(item.id, { checklist: next }, "Could not update checklist step.");
  }

  async function addStep() {
    const label = stepDraft.trim();
    if (!label) return;
    const next = [
      ...item.checklist,
      { id: `step_${Date.now()}_${item.checklist.length + 1}`, label, done: false },
    ];
    const updated = await onPatch(
      item.id,
      { checklist: next },
      "Could not add checklist step."
    );
    if (updated) setStepDraft("");
  }

  async function removeStep(stepId: string) {
    const next = item.checklist.filter((step) => step.id !== stepId);
    await onPatch(item.id, { checklist: next }, "Could not remove checklist step.");
  }

  async function saveTracking() {
    await onPatch(
      item.id,
      {
        deadline: deadlineDraft.trim() || null,
        submissionChannel: channelDraft,
        applicationUrl: appUrlDraft.trim() || null,
      },
      "Could not save deadline and submission channel.",
      "Tracking details saved."
    );
  }

  async function saveNotes() {
    await onPatch(
      item.id,
      { notes: notesDraft },
      "Could not save notes.",
      "Notes saved."
    );
  }

  const doneCount = item.checklist.filter((s) => s.done).length;

  return (
    <div className="space-y-4">
      <Section
        title="Checklist"
        helperText={`${doneCount} of ${item.checklist.length} steps completed`}
      >
        <div className="space-y-2">
          {item.checklist.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              No checklist steps yet. Add your own or run Prepare application.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {item.checklist.map((step) => (
                <li
                  key={step.id}
                  className="flex items-start justify-between gap-2 rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2"
                >
                  <label className="flex min-h-[32px] flex-1 cursor-pointer items-start gap-2.5 text-sm text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={step.done}
                      disabled={busy}
                      onChange={() => void toggleStep(step.id)}
                      className="mt-1 h-4 w-4 accent-[var(--accent)]"
                    />
                    <span
                      className={
                        step.done
                          ? "line-through text-[var(--ink-muted)]"
                          : "text-[var(--ink)]"
                      }
                    >
                      {step.label}
                    </span>
                  </label>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void removeStep(step.id)}
                    aria-label={`Remove step ${step.label}`}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={stepDraft}
              onChange={(e) => setStepDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void addStep();
                }
              }}
              placeholder="Add checklist step..."
              aria-label="New checklist step"
              className={UI_INPUT_CLASS}
            />
            <Button
              variant="secondary"
              size="md"
              disabled={busy || !stepDraft.trim()}
              onClick={() => void addStep()}
            >
              Add
            </Button>
          </div>
        </div>
      </Section>

      <Section
        title="Submission details & outcome"
        helperText={
          item.deadline
            ? `Current deadline: ${formatDateDisplay(item.deadline)}`
            : "Set a deadline and submission channel so urgent alerts stay accurate."
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Deadline" htmlFor={`dl-${item.id}`}>
            <input
              id={`dl-${item.id}`}
              type="date"
              value={deadlineDraft}
              onChange={(e) => setDeadlineDraft(e.target.value)}
              className={UI_INPUT_CLASS}
            />
          </FormField>

          <FormField label="Submission channel" htmlFor={`ch-${item.id}`}>
            <select
              id={`ch-${item.id}`}
              value={channelDraft}
              onChange={(e) =>
                setChannelDraft(e.target.value as SubmissionChannel)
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

          <div className="sm:col-span-2">
            <FormField label="Application link" htmlFor={`url-${item.id}`}>
              <input
                id={`url-${item.id}`}
                type="url"
                value={appUrlDraft}
                onChange={(e) => setAppUrlDraft(e.target.value)}
                placeholder="https://..."
                className={UI_INPUT_CLASS}
              />
            </FormField>
          </div>

          <FormField label="Application outcome" htmlFor={`out-${item.id}`}>
            <select
              id={`out-${item.id}`}
              value={item.outcomeStage || "Pending"}
              disabled={busy}
              onChange={(e) =>
                void onPatch(
                  item.id,
                  { outcomeStage: e.target.value as OutcomeStage },
                  "Could not update outcome.",
                  `Outcome updated to ${e.target.value}.`
                )
              }
              className={UI_SELECT_CLASS}
            >
              {OUTCOME_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>
          </FormField>

          <div className="flex items-end justify-end">
            <Button
              variant="secondary"
              size="md"
              disabled={busy}
              onClick={() => void saveTracking()}
            >
              Save tracking details
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Notes" helperText="Private notes only visible to you.">
        <div className="space-y-2.5">
          <textarea
            rows={4}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            placeholder="Referees, fee waiver status, interview dates, or personal reminders..."
            aria-label="Private opportunity notes"
            className={UI_TEXTAREA_CLASS}
          />
          <div className="flex justify-end">
            <Button
              variant="secondary"
              size="md"
              disabled={busy}
              onClick={() => void saveNotes()}
            >
              Save notes
            </Button>
          </div>
        </div>
      </Section>
    </div>
  );
}
