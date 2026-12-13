"use client";

import Link from "next/link";
import { useState } from "react";
import { apiFetch } from "@/lib/api-browser";
import type { EmailAccountDto } from "@/lib/email/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { InlineStatus } from "@/components/ui/inline-status";
import { Section } from "@/components/ui/section";
import { StatusPill, type StatusToken } from "@/components/ui/status-pill";

function formatTimestamp(iso: string | null): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusTokenFor(status: EmailAccountDto["connectionStatus"]): StatusToken {
  switch (status) {
    case "connected":
      return "MATCHED";
    case "expired":
    case "revoked":
    case "error":
      return "CLOSING_SOON";
    default:
      return "COMMUNITY";
  }
}

export function GmailConnectionSection({
  initialAccounts = [],
  gmailConfigured = false,
  connectedEmail = null,
  oauthError = null,
}: {
  initialAccounts?: EmailAccountDto[];
  gmailConfigured?: boolean;
  connectedEmail?: string | null;
  oauthError?: string | null;
}) {
  const [accounts, setAccounts] = useState<EmailAccountDto[]>(initialAccounts);
  const [connecting, setConnecting] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] =
    useState<EmailAccountDto | null>(null);
  const [disconnectBusy, setDisconnectBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "info";
    message: string;
  } | null>(() => {
    if (connectedEmail) {
      return {
        tone: "success",
        message: `Connected Gmail account ${connectedEmail}.`,
      };
    }
    if (oauthError) {
      return {
        tone: "error",
        message: `Gmail authorization failed: ${oauthError}`,
      };
    }
    return null;
  });

  async function handleConnectGmail() {
    setConnecting(true);
    setFeedback(null);
    try {
      const data = await apiFetch<{ authUrl: string }>(
        "/api/email/gmail/connect",
        { method: "POST" }
      );
      window.location.assign(data.authUrl);
    } catch (err) {
      setFeedback({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not start Gmail OAuth flow.",
      });
      setConnecting(false);
    }
  }

  async function handleRefreshAccount(accountId: string) {
    setRefreshingId(accountId);
    setFeedback(null);
    try {
      const data = await apiFetch<{ account: EmailAccountDto }>(
        `/api/email/accounts/${accountId}/refresh`,
        { method: "POST" }
      );
      setAccounts((prev) =>
        prev.map((item) => (item.id === accountId ? data.account : item))
      );
      setFeedback({
        tone: "success",
        message: `Verified active OAuth token for ${data.account.emailAddress}.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to refresh Gmail connection.",
      });
    } finally {
      setRefreshingId(null);
    }
  }

  async function handleSyncAccount(accountId: string, emailAddress: string) {
    setSyncingId(accountId);
    setFeedback(null);
    try {
      const data = await apiFetch<{
        accountId: string;
        fetchedCount: number;
        importedCount: number;
        skippedCount: number;
      }>(`/api/email/accounts/${accountId}/sync`, { method: "POST" });
      const nowIso = new Date().toISOString();
      setAccounts((prev) =>
        prev.map((item) =>
          item.id === accountId
            ? { ...item, lastSyncedAt: nowIso, lastSyncError: null }
            : item
        )
      );
      setFeedback({
        tone: "success",
        message: `Synced ${emailAddress}: checked ${data.fetchedCount} recent messages, imported ${data.importedCount} new replies (${data.skippedCount} already synced). Open Replies to review matched applications.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to sync Gmail replies.",
      });
    } finally {
      setSyncingId(null);
    }
  }

  async function handleConfirmDisconnect() {
    if (!disconnectTarget) return;
    setDisconnectBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/email/accounts/${disconnectTarget.id}`, {
        method: "DELETE",
        body: JSON.stringify({ deleteImportedData: true }),
      });
      setAccounts((prev) =>
        prev.filter((item) => item.id !== disconnectTarget.id)
      );
      setFeedback({
        tone: "success",
        message: `Disconnected ${disconnectTarget.emailAddress} and removed stored connection credentials.`,
      });
      setDisconnectTarget(null);
    } catch (err) {
      setFeedback({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to disconnect email account.",
      });
    } finally {
      setDisconnectBusy(false);
    }
  }

  return (
    <Section
      title="Gmail integration (read-only)"
      helperText="Optional and later. The privacy-first path is paste or forward in Replies — no inbox password. If you connect Gmail, it stays read-only and still never sends mail."
      action={
        <Button
          variant="primary"
          size="sm"
          disabled={!gmailConfigured || connecting}
          onClick={() => void handleConnectGmail()}
        >
          {connecting ? "Redirecting..." : "Connect Gmail"}
        </Button>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-[var(--ink-secondary)]">
          Prefer not to connect an inbox?{" "}
          <Link
            href="/replies?view=setup"
            className="font-medium text-[var(--accent)] underline underline-offset-2"
          >
            Set up paste and forwarding in Replies
          </Link>
          .
        </p>
        {feedback ? (
          <InlineStatus variant={feedback.tone} message={feedback.message} />
        ) : null}

        {!gmailConfigured ? (
          <InlineStatus
            variant="info"
            title="Gmail connection unavailable"
            message="Gmail sign-in is not enabled on this server yet. Contact your workspace administrator if you need email tracking enabled."
          />
        ) : null}

        {accounts.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)]">
            No Gmail accounts connected yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)] rounded-[8px] border border-[var(--border)] bg-[var(--canvas)]">
            {accounts.map((account) => (
              <li
                key={account.id}
                className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] font-mono text-[11px] font-semibold text-[var(--ink-secondary)]"
                  >
                    M
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ink)] truncate">
                        {account.emailAddress}
                      </span>
                      <StatusPill
                        token={statusTokenFor(account.connectionStatus)}
                        label={account.connectionStatus}
                      />
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Last synced: {formatTimestamp(account.lastSyncedAt)} ·
                      Token expires: {formatTimestamp(account.tokenExpiresAt)}
                    </p>
                    {account.lastSyncError ? (
                      <p className="text-xs text-[var(--status-closing-fg)]">
                        {account.lastSyncError}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={syncingId === account.id || refreshingId === account.id}
                    onClick={() => void handleSyncAccount(account.id, account.emailAddress)}
                  >
                    {syncingId === account.id ? "Syncing..." : "Sync Replies"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={refreshingId === account.id || syncingId === account.id}
                    onClick={() => void handleRefreshAccount(account.id)}
                  >
                    {refreshingId === account.id
                      ? "Refreshing..."
                      : "Verify & Refresh"}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setDisconnectTarget(account)}
                  >
                    Disconnect
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={disconnectTarget !== null}
        title="Disconnect Gmail account?"
        description={
          disconnectTarget
            ? `This will revoke OpportunityHub's access to ${disconnectTarget.emailAddress} and delete stored connection credentials and imported email data.`
            : ""
        }
        confirmLabel="Disconnect & Delete"
        destructive
        busy={disconnectBusy}
        onConfirm={() => void handleConfirmDisconnect()}
        onCancel={() => {
          if (!disconnectBusy) setDisconnectTarget(null);
        }}
      />
    </Section>
  );
}
