"use client";

import { useState } from "react";
import type { RepliesSetupState } from "@/lib/replies/types";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import { InlineStatus } from "@/components/ui/inline-status";
import { PageHeader } from "@/components/ui/page-header";

function MethodCard({
  title,
  kicker,
  body,
  selected,
  onSelect,
  badge,
}: {
  title: string;
  kicker: string;
  body: string;
  selected: boolean;
  onSelect: () => void;
  badge?: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full rounded-[12px] border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        selected
          ? "border-[var(--status-matched-border)] bg-[var(--accent-soft)]/70"
          : "border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
          {kicker}
        </p>
        {badge ? (
          <span className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
            {badge}
          </span>
        ) : null}
      </div>
      <h3 className="mt-1 text-sm font-semibold text-[var(--ink)]">{title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">{body}</p>
      <p className="mt-3 text-[11px] font-medium text-[var(--ink)]">
        {selected ? "Selected" : "Tap to include"}
      </p>
    </button>
  );
}

export function RepliesSetup({
  initial,
  onComplete,
  onSkipToInbox,
}: {
  initial: RepliesSetupState;
  onComplete: (setup: RepliesSetupState) => void;
  onSkipToInbox?: () => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [forwardEnabled, setForwardEnabled] = useState(initial.forwardEnabled);
  const [inboxLaterNoted, setInboxLaterNoted] = useState(initial.inboxLaterNoted);
  const [notifyInHub, setNotifyInHub] = useState(initial.notifyInHub);
  const [copied, setCopied] = useState(false);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(initial.forwardAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function finish() {
    onComplete({
      ...initial,
      completed: true,
      pasteEnabled: true,
      forwardEnabled,
      inboxLaterNoted,
      notifyInHub,
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="EMPLOYER REPLIES"
        title="Keep every reply next to the job you applied for"
        description="Paste or forward employer emails. The hub matches them to an application, proposes a next step, and waits for you. Nothing is sent or changed without your approval."
        backHref={onSkipToInbox ? "/replies" : undefined}
        backLabel={onSkipToInbox ? "Back to inbox" : undefined}
      />

      <ol className="flex flex-wrap gap-2 text-[11px] font-medium" aria-label="Setup steps">
        {[
          { n: 1, label: "Why this is safe" },
          { n: 2, label: "How emails arrive" },
          { n: 3, label: "You stay in control" },
        ].map((item) => (
          <li
            key={item.n}
            className={`rounded-[6px] border px-2.5 py-1 ${
              step === item.n
                ? "border-[var(--status-matched-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border)] text-[var(--ink-secondary)]"
            }`}
          >
            {item.n}. {item.label}
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <Card>
          <CardSection className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              One place for “did they write back?”
            </h2>
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
              Students lose confirmation emails, interview invites, and rejections
              across inboxes. Replies lives next to your pipeline so each message
              is tied to a job — with a proposed action you can accept or ignore.
            </p>
            <ul className="space-y-2 text-sm text-[var(--ink)]">
              <li className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2">
                We never send email for you. Drafts stay here until you copy them.
              </li>
              <li className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2">
                We never change an application status until you approve it.
              </li>
              <li className="rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2">
                Full inbox login is optional and later. Paste and forward work now.
              </li>
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="primary" onClick={() => setStep(2)}>
                Choose how emails arrive
              </Button>
            </div>
          </CardSection>
        </Card>
      ) : null}

      {step === 2 ? (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <MethodCard
              kicker="Always on"
              title="Paste an email"
              body="Copy the message from your inbox and drop it here. Best when you already spotted the reply."
              selected
              onSelect={() => undefined}
              badge="Recommended"
            />
            <MethodCard
              kicker="Free · no password"
              title="Forward to a hub address"
              body="Create a filter in Gmail, Outlook, or campus mail: forward mail from careers@ to this address."
              selected={forwardEnabled}
              onSelect={() => setForwardEnabled((v) => !v)}
            />
            <MethodCard
              kicker="Later"
              title="Connect the whole inbox"
              body="Read-only Gmail may come later. You do not need it to start, and it will still never send mail."
              selected={inboxLaterNoted}
              onSelect={() => setInboxLaterNoted((v) => !v)}
              badge="Not required"
            />
          </div>

          {forwardEnabled ? (
            <Card>
              <CardSection className="space-y-3">
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  Your forwarding address
                </h3>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Only mail you forward here is stored in the hub. We do not scan
                  the rest of your inbox.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <code className="min-h-[44px] flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink)] wrap-anywhere">
                    {initial.forwardAddress}
                  </code>
                  <Button variant="secondary" onClick={() => void copyAddress()}>
                    {copied ? "Copied" : "Copy address"}
                  </Button>
                </div>
                <ol className="list-decimal space-y-1 pl-4 text-xs text-[var(--ink-secondary)]">
                  <li>Open your mail app’s filters or rules.</li>
                  <li>
                    If From contains careers, talent, hr, or recruiting — or the
                    subject looks like an application — forward it here.
                  </li>
                  <li>Keep a copy in your own inbox. The hub is a map, not a vault.</li>
                </ol>
              </CardSection>
            </Card>
          ) : null}

          {inboxLaterNoted ? (
            <InlineStatus
              variant="info"
              title="Inbox connect stays optional"
              message="When it ships, it will be read-only, with a clear list of what we look for. You can ignore this for now."
            />
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button variant="primary" onClick={() => setStep(3)}>
              Continue
            </Button>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <Card>
          <CardSection className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              An agent proposes. You decide.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
              Each reply can suggest a draft, a reminder, a status change, a
              gentle note after a rejection, or a scam warning. Selected actions
              stay inside the hub until you copy a draft or confirm a change.
            </p>
            <label className="flex min-h-[44px] items-start gap-2 text-sm text-[var(--ink)]">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--accent)]"
                checked={notifyInHub}
                onChange={(e) => setNotifyInHub(e.target.checked)}
              />
              <span>
                Notify me in the hub when a new employer reply lands.
                <span className="block text-xs text-[var(--ink-secondary)]">
                  No extra emails from us. The bell on the top bar is enough.
                </span>
              </span>
            </label>
            <InlineStatus
              variant="success"
              title="You can leave anytime"
              message="Disconnect forwarding, delete a pasted message, or skip every proposal. Samples in the inbox are labeled so you can tell them from your own mail."
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button variant="primary" onClick={finish}>
                Open my replies inbox
              </Button>
            </div>
          </CardSection>
        </Card>
      ) : null}
    </div>
  );
}
