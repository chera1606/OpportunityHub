"use client";

import { useMemo, useState } from "react";
import { apiFetch } from "@/lib/api-browser";
import { mapEmailReplyDtoToUi } from "@/lib/replies/api-adapter";
import { classifyEmployerEmail } from "@/lib/replies/classify";
import type { ClassifyResult } from "@/lib/replies/classify";
import type { EmailReplyDto } from "@/lib/services/email-reply-service";
import type { EmployerReply, SavedApplicationOption } from "@/lib/replies/types";
import { CATEGORY_LABEL } from "@/lib/replies/types";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import {
  FormField,
  UI_INPUT_CLASS,
  UI_SELECT_CLASS,
  UI_TEXTAREA_CLASS,
} from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";
import { StatusPill } from "@/components/ui/status-pill";

function parseRawPaste(raw: string): {
  senderName: string;
  senderEmail: string;
  subject: string;
  body: string;
} {
  const fromMatch = raw.match(/^from:\s*(.+)$/im);
  const subjectMatch = raw.match(/^subject:\s*(.+)$/im);
  const fromLine = fromMatch?.[1]?.trim() ?? "";
  const emailMatch = fromLine.match(/<([^>]+)>/) || fromLine.match(/(\S+@\S+)/);
  const senderEmail = emailMatch?.[1] ?? "";
  const senderName = fromLine.replace(/<[^>]+>/, "").trim() || senderEmail;
  const subject = subjectMatch?.[1]?.trim() ?? "";
  const parts = raw.split(/\n\s*\n/);
  const body = parts.length > 1 ? parts.slice(1).join("\n\n").trim() : raw.trim();
  return { senderName, senderEmail, subject, body };
}

export function PasteEmailDrawer({
  open,
  onClose,
  applications,
  onSave,
  onApiSaved,
}: {
  open: boolean;
  onClose: () => void;
  applications: SavedApplicationOption[];
  onSave: (input: {
    senderName: string;
    senderEmail: string;
    subject: string;
    body: string;
    analysis: ClassifyResult;
    matchedApplicationId: string | null;
  }) => void;
  onApiSaved?: (reply: EmployerReply) => void;
}) {
  const [raw, setRaw] = useState("");
  const [senderName, setSenderName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [analysis, setAnalysis] = useState<ClassifyResult | null>(null);
  const [matchId, setMatchId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canAnalyze = useMemo(
    () => Boolean(subject.trim() || body.trim() || raw.trim()),
    [subject, body, raw]
  );

  function applyRaw() {
    const parsed = parseRawPaste(raw);
    if (parsed.senderName) setSenderName(parsed.senderName);
    if (parsed.senderEmail) setSenderEmail(parsed.senderEmail);
    if (parsed.subject) setSubject(parsed.subject);
    if (parsed.body) setBody(parsed.body);
  }

  async function analyze() {
    setBusy(true);
    setErrorMsg(null);
    const parsed = parseRawPaste(raw);
    const sourceBody = body.trim() || parsed.body;
    const sourceSubject = subject.trim() || parsed.subject;
    const sourceSenderName = senderName.trim() || parsed.senderName;
    const sourceSenderEmail = senderEmail.trim() || parsed.senderEmail;
    const formattedSender = sourceSenderEmail
      ? sourceSenderName && sourceSenderName !== sourceSenderEmail
        ? `${sourceSenderName} <${sourceSenderEmail}>`
        : sourceSenderEmail
      : sourceSenderName;

    try {
      const res = await apiFetch<{ reply: EmailReplyDto }>("/api/email/replies", {
        method: "POST",
        body: JSON.stringify({
          sender: formattedSender,
          subject: sourceSubject,
          rawBody: sourceBody || sourceSubject,
          ingestionSource: "paste",
          ...(matchId && !matchId.startsWith("demo-") ? { savedOpportunityId: matchId } : {}),
        }),
      });
      const mapped = mapEmailReplyDtoToUi(res.reply);
      onApiSaved?.(mapped);
      resetAndClose();
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      // Surface guardrail / validation errors directly; fall back to local preview only if AI service is offline
      if (msg && !msg.toLowerCase().includes("unreachable") && !msg.toLowerCase().includes("502")) {
        setErrorMsg(msg);
        setBusy(false);
        return;
      }
      const result = classifyEmployerEmail({
        senderName: sourceSenderName,
        senderEmail: sourceSenderEmail,
        subject: sourceSubject,
        body: sourceBody,
        applications,
      });
      setAnalysis(result);
      setMatchId(result.matchedApplicationId ?? "");
      setBusy(false);
    }
  }

  function resetAndClose() {
    setRaw("");
    setSenderName("");
    setSenderEmail("");
    setSubject("");
    setBody("");
    setAnalysis(null);
    setMatchId("");
    setErrorMsg(null);
    onClose();
  }

  function save() {
    if (!analysis) return;
    onSave({
      senderName: senderName || "Employer",
      senderEmail,
      subject: subject || "(no subject)",
      body: body || raw,
      analysis: {
        ...analysis,
        matchedApplicationId: matchId || null,
        matchNeedsConfirm: !matchId,
      },
      matchedApplicationId: matchId || null,
    });
    resetAndClose();
  }

  return (
    <Drawer
      open={open}
      onClose={resetAndClose}
      size="lg"
      title="Paste an employer email"
      subtitle="Only this message is stored. We do not open the rest of your inbox."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={resetAndClose}>
            Cancel
          </Button>
          {errorMsg ? (
          <InlineStatus variant="error" title="Could not analyze email" message={errorMsg} />
        ) : null}

        {analysis ? (
            <Button variant="primary" onClick={save}>
              Add to inbox for review
            </Button>
          ) : (
            <Button variant="primary" disabled={!canAnalyze || busy} onClick={analyze}>
              {busy ? "Reading…" : "Read this email"}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <FormField
          label="Paste the full email (optional)"
          htmlFor="paste-raw"
          helperText="If the paste includes From: and Subject: lines, we fill the fields below."
        >
          <textarea
            id="paste-raw"
            rows={6}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            onBlur={() => {
              if (raw.trim()) applyRaw();
            }}
            placeholder={"From: Talent Team <careers@example.org>\nSubject: Interview invitation\n\nDear candidate…"}
            className={UI_TEXTAREA_CLASS}
          />
        </FormField>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="From name" htmlFor="paste-name">
            <input
              id="paste-name"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              className={UI_INPUT_CLASS}
            />
          </FormField>
          <FormField label="From email" htmlFor="paste-email">
            <input
              id="paste-email"
              type="email"
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              className={UI_INPUT_CLASS}
            />
          </FormField>
        </div>

        <FormField label="Subject" htmlFor="paste-subject" required>
          <input
            id="paste-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className={UI_INPUT_CLASS}
          />
        </FormField>
        <FormField label="Message" htmlFor="paste-body" required>
          <textarea
            id="paste-body"
            rows={8}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className={UI_TEXTAREA_CLASS}
          />
        </FormField>

        {errorMsg ? (
          <InlineStatus variant="error" title="Could not analyze email" message={errorMsg} />
        ) : null}

        {analysis ? (
          <div className="space-y-3 rounded-[12px] border border-[var(--border)] bg-[var(--canvas)] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill
                token={analysis.scamRisk === "high" ? "MISSING" : "NEEDS_CONFIRMATION"}
                label={CATEGORY_LABEL[analysis.category]}
              />
              {analysis.scamRisk !== "low" ? (
                <StatusPill token="MISSING" label="Scam watch" />
              ) : null}
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              {analysis.summary}
            </p>
            <FormField
              label="Match to an application"
              htmlFor="paste-match"
              helperText="If this is wrong, pick the job yourself. Unmatched mail stays in Needs you."
            >
              <select
                id="paste-match"
                value={matchId}
                onChange={(e) => setMatchId(e.target.value)}
                className={UI_SELECT_CLASS}
              >
                <option value="">Not sure yet</option>
                {applications.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.organization} — {app.title}
                    {app.demo ? " (sample)" : ""}
                  </option>
                ))}
              </select>
            </FormField>
            {analysis.scamRisk === "high" ? (
              <InlineStatus
                variant="error"
                title="Do not pay or share banking details"
                message={analysis.scamWarnings[0] ?? "Treat this as a warning."}
              />
            ) : null}
          </div>
        ) : (
          <InlineStatus
            variant="info"
            message="We will classify the message and propose actions. You still approve every step after it lands in the inbox."
          />
        )}
      </div>
    </Drawer>
  );
}
