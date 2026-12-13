"use client";

import { useMemo, useState } from "react";
import { classifyEmployerEmail } from "@/lib/replies/classify";
import type { ClassifyResult } from "@/lib/replies/classify";
import type { SavedApplicationOption } from "@/lib/replies/types";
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
}) {
  const [raw, setRaw] = useState("");
  const [senderName, setSenderName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [analysis, setAnalysis] = useState<ClassifyResult | null>(null);
  const [matchId, setMatchId] = useState<string>("");
  const [busy, setBusy] = useState(false);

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

  function analyze() {
    setBusy(true);
    window.setTimeout(() => {
      const sourceBody = body.trim() || parseRawPaste(raw).body;
      const sourceSubject = subject.trim() || parseRawPaste(raw).subject;
      const result = classifyEmployerEmail({
        senderName: senderName || parseRawPaste(raw).senderName,
        senderEmail: senderEmail || parseRawPaste(raw).senderEmail,
        subject: sourceSubject,
        body: sourceBody,
        applications,
      });
      setAnalysis(result);
      setMatchId(result.matchedApplicationId ?? "");
      setBusy(false);
    }, 450);
  }

  function resetAndClose() {
    setRaw("");
    setSenderName("");
    setSenderEmail("");
    setSubject("");
    setBody("");
    setAnalysis(null);
    setMatchId("");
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
