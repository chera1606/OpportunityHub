"use client";

import { useState } from "react";
import type { EmailAccountDto } from "@/lib/email/types";
import type { WorkAuthType, WorkAuthorizationRecord } from "@/lib/types/ai";
import { GmailConnectionSection } from "@/components/profile/gmail-connection-section";
import { WORK_AUTH_LABELS } from "@/components/profile/profile-helpers";
import { Button } from "@/components/ui/button";
import {
  FormField,
  UI_INPUT_CLASS,
  UI_SELECT_CLASS,
  UI_TEXTAREA_CLASS,
} from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";
import { ListRow } from "@/components/ui/list-row";
import { Section } from "@/components/ui/section";
import { StatusPill } from "@/components/ui/status-pill";

export function ProfilePreferencesTab({
  workAuthorizations,
  cvText,
  onWorkAuthChange,
  onCvTextChange,
  initialEmailAccounts = [],
  gmailConfigured = false,
  gmailConnectedEmail = null,
  gmailOauthError = null,
}: {
  workAuthorizations: WorkAuthorizationRecord[];
  cvText: string;
  onWorkAuthChange: (next: WorkAuthorizationRecord[]) => void;
  onCvTextChange: (next: string) => void;
  initialEmailAccounts?: EmailAccountDto[];
  gmailConfigured?: boolean;
  gmailConnectedEmail?: string | null;
  gmailOauthError?: string | null;
}) {
  const [regionInput, setRegionInput] = useState("");
  const [authType, setAuthType] = useState<WorkAuthType>("citizen_or_pr");
  const [requiresSponsorship, setRequiresSponsorship] = useState(false);
  const [showPrivacyMore, setShowPrivacyMore] = useState(false);

  function handleAddWorkAuth() {
    const region = regionInput.trim();
    if (!region) return;
    onWorkAuthChange([
      ...workAuthorizations,
      {
        region,
        authorization_type: authType,
        requires_sponsorship: requiresSponsorship,
        verification_status: "user_provided",
        updated_at: new Date().toISOString(),
      },
    ]);
    setRegionInput("");
    setRequiresSponsorship(false);
  }

  return (
    <div className="space-y-5">
      <Section
        title="Work authorization & visa sponsorship"
        helperText="Used to hide jobs you cannot legally take. We never guess work authorization from your city."
      >
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto] md:items-end">
            <div className="min-w-0">
              <FormField label="Country / region" htmlFor="wa-region">
                <input
                  id="wa-region"
                  type="text"
                  value={regionInput}
                  onChange={(e) => setRegionInput(e.target.value)}
                  placeholder="e.g. ET, US, EU, UK"
                  className={UI_INPUT_CLASS}
                />
              </FormField>
            </div>

            <div className="min-w-0">
              <FormField label="Authorization status" htmlFor="wa-type">
                <select
                  id="wa-type"
                  value={authType}
                  onChange={(e) => setAuthType(e.target.value as WorkAuthType)}
                  className={UI_SELECT_CLASS}
                >
                  {(Object.keys(WORK_AUTH_LABELS) as WorkAuthType[]).map((key) => (
                    <option key={key} value={key}>
                      {WORK_AUTH_LABELS[key]}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <Button
              variant="secondary"
              className="min-h-[44px] sm:min-h-[36px] shrink-0"
              onClick={handleAddWorkAuth}
              disabled={!regionInput.trim()}
            >
              Add region
            </Button>
          </div>

          <label className="flex min-h-[44px] sm:min-h-0 items-center gap-2 text-sm text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={requiresSponsorship}
              onChange={(e) => setRequiresSponsorship(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Requires employer visa sponsorship in this region
          </label>

          {workAuthorizations.length > 0 ? (
            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {workAuthorizations.map((w, idx) => (
                <ListRow
                  key={`${w.region}-${idx}`}
                  title={`${w.region} — ${WORK_AUTH_LABELS[w.authorization_type]}`}
                  meta={
                    w.requires_sponsorship
                      ? "Requires employer visa sponsorship"
                      : "No visa sponsorship needed"
                  }
                  status={<StatusPill token="COMMUNITY" label="Confirmed by you" />}
                  trailing={
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        onWorkAuthChange(
                          workAuthorizations.filter((_, i) => i !== idx)
                        )
                      }
                    >
                      Remove
                    </Button>
                  }
                />
              ))}
            </div>
          ) : null}

          <p className="text-xs text-[var(--ink-secondary)]">
            Your work authorization stays private in your account database.{" "}
            <button
              type="button"
              onClick={() => setShowPrivacyMore((p) => !p)}
              className="font-medium text-[var(--accent)] underline underline-offset-2"
            >
              {showPrivacyMore ? "Hide privacy details" : "Learn more"}
            </button>
          </p>

          {showPrivacyMore ? (
            <InlineStatus
              variant="info"
              message="OpportunityHub only uses your work authorization locally to check visa rules on postings and warn you before you spend time applying."
            />
          ) : null}
        </div>
      </Section>

      <Section
        title="Plain-text CV highlights (optional)"
        helperText="Fallback bullets used by Application Prep when you haven't uploaded a PDF/DOCX yet."
      >
        <FormField label="CV or project highlights" htmlFor="pref-cv-text">
          <textarea
            id="pref-cv-text"
            rows={5}
            value={cvText}
            onChange={(e) => onCvTextChange(e.target.value)}
            placeholder="Paste key projects, coursework, or experience bullets..."
            className={UI_TEXTAREA_CLASS}
          />
        </FormField>
      </Section>

      <GmailConnectionSection
        initialAccounts={initialEmailAccounts}
        gmailConfigured={gmailConfigured}
        connectedEmail={gmailConnectedEmail}
        oauthError={gmailOauthError}
      />
    </div>
  );
}
