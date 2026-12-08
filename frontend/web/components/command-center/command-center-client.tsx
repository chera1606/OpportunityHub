"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/api-browser";
import type { EmailAccountDto } from "@/lib/email/types";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineStatus } from "@/components/ui/inline-status";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export type CommandCenterTab =
  | "overview"
  | "inbox"
  | "actions"
  | "interviews"
  | "insights"
  | "settings";

export interface CommandCenterSummary {
  totalSaved: number;
  activeApplications: number;
  interviewingCount: number;
  offersCount: number;
  rejectedCount: number;
}

const TABS: Array<{ id: CommandCenterTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "inbox", label: "Communication Inbox" },
  { id: "actions", label: "Action Center" },
  { id: "interviews", label: "Interviews & Reminders" },
  { id: "insights", label: "Application Insights" },
  { id: "settings", label: "Email Settings" },
];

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

function statusBadgeClasses(status: EmailAccountDto["connectionStatus"]): string {
  switch (status) {
    case "connected":
      return "border-[var(--status-eligible-border)] bg-[var(--status-eligible-bg)] text-[var(--status-eligible-fg)]";
    case "expired":
    case "revoked":
    case "error":
      return "border-[var(--status-closing-border)] bg-[var(--status-closing-bg)] text-[var(--status-closing-fg)]";
    default:
      return "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--ink-secondary)]";
  }
}

export function CommandCenterClient({
  initialAccounts,
  gmailConfigured,
  summary,
}: {
  initialAccounts: EmailAccountDto[];
  gmailConfigured: boolean;
  summary: CommandCenterSummary;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab") as CommandCenterTab | null;
  const connectedEmail = searchParams.get("connected");
  const oauthError = searchParams.get("oauth_error");

  const [activeTab, setActiveTab] = useState<CommandCenterTab>(
    requestedTab && TABS.some((t) => t.id === requestedTab)
      ? requestedTab
      : "overview"
  );
  const [accounts, setAccounts] = useState<EmailAccountDto[]>(initialAccounts);
  const [connecting, setConnecting] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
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

  const activeAccount = useMemo(
    () => accounts.find((acc) => acc.connectionStatus === "connected") ?? null,
    [accounts]
  );

  function selectTab(tab: CommandCenterTab) {
    setActiveTab(tab);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    params.delete("connected");
    params.delete("oauth_error");
    router.replace(`/command-center?${params.toString()}`, { scroll: false });
  }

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
      const latest = await apiFetch<{ accounts: EmailAccountDto[] }>(
        "/api/email/accounts"
      ).catch(() => null);
      if (latest) setAccounts(latest.accounts);
    } finally {
      setRefreshingId(null);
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
    <div className="space-y-6">
      <PageHeader
        title="Application Command Center"
        description="Track employer communications, upcoming interviews, and follow-up actions across your submitted applications."
        action={
          activeAccount ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => selectTab("settings")}
            >
              Gmail: {activeAccount.emailAddress}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => selectTab("settings")}
            >
              Connect Gmail
            </Button>
          )
        }
        below={
          <div
            role="tablist"
            aria-label="Command Center sections"
            className="flex flex-wrap gap-1.5"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => selectTab(tab.id)}
                  className={`inline-flex items-center rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    selected
                      ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm"
                      : "bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        }
      />

      {feedback ? (
        <InlineStatus variant={feedback.tone} message={feedback.message} />
      ) : null}

      {activeTab === "overview" ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Card className="p-4 space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Active Applications
              </p>
              <p className="text-2xl font-semibold tabular-nums text-[var(--ink)]">
                {summary.activeApplications}
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Submitted in pipeline
              </p>
            </Card>
            <Card className="p-4 space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Interviewing
              </p>
              <p className="text-2xl font-semibold tabular-nums text-[var(--ink)]">
                {summary.interviewingCount}
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Pipeline stage
              </p>
            </Card>
            <Card className="p-4 space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Offers
              </p>
              <p className="text-2xl font-semibold tabular-nums text-[var(--ink)]">
                {summary.offersCount}
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Recorded offers
              </p>
            </Card>
            <Card className="p-4 space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Rejections
              </p>
              <p className="text-2xl font-semibold tabular-nums text-[var(--ink)]">
                {summary.rejectedCount}
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Closed applications
              </p>
            </Card>
            <Card className="p-4 space-y-1 col-span-2 sm:col-span-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Connected Email
              </p>
              <p className="text-2xl font-semibold tabular-nums text-[var(--ink)]">
                {accounts.filter((a) => a.connectionStatus === "connected").length}
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                {activeAccount ? activeAccount.emailAddress : "Not connected"}
              </p>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--ink)]">
                  Next Actions
                </h2>
                <Link
                  href="/pipeline"
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  Open Pipeline
                </Link>
              </div>
              {!activeAccount ? (
                <EmptyState
                  title="Connect Gmail to activate follow-up tracking"
                  description="Link your Gmail account in Email Settings so OpportunityHub can monitor application replies, detect interview invites, and prepare response drafts."
                  actionLabel="Go to Email Settings"
                  onAction={() => selectTab("settings")}
                />
              ) : (
                <EmptyState
                  title="No pending communication tasks yet"
                  description="Your Gmail account is connected. Incremental email synchronization and AI classification will populate tasks here in the next phase."
                />
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--ink)]">
                Latest Activity Timeline
              </h2>
              <EmptyState
                title="No synced email events yet"
                description={
                  summary.totalSaved === 0
                    ? "Save and submit opportunities in your Pipeline first, then connect Gmail to see employer responses on your timeline."
                    : "Synced employer confirmations, assessments, interview invites, and rejections will appear here chronologically."
                }
              />
            </Card>
          </div>
        </div>
      ) : null}

      {activeTab === "inbox" ? (
        <Card className="p-6">
          <EmptyState
            title="Communication Inbox"
            description={
              activeAccount
                ? `Connected to ${activeAccount.emailAddress}. Incremental Gmail message synchronization (Phase 2) will display application-related threads here.`
                : "Connect a Gmail account in Email Settings to view application-related employer emails here."
            }
            actionLabel={!activeAccount ? "Connect Gmail" : undefined}
            onAction={!activeAccount ? () => selectTab("settings") : undefined}
          />
        </Card>
      ) : null}

      {activeTab === "actions" ? (
        <Card className="p-6">
          <EmptyState
            title="Action Center"
            description="Pending employer requests, unmatched email reviews, and AI-prepared response drafts requiring your approval will appear here."
          />
        </Card>
      ) : null}

      {activeTab === "interviews" ? (
        <Card className="p-6">
          <EmptyState
            title="Interviews & Reminders"
            description="Extracted interview schedules, meeting links, response deadlines, and follow-up reminders will appear here."
          />
        </Card>
      ) : null}

      {activeTab === "insights" ? (
        <Card className="p-6">
          <EmptyState
            title="Application Insights"
            description="Response rates, rejection feedback summaries, and stage conversion metrics across your real applications will appear here as data accumulates."
          />
        </Card>
      ) : null}

      {activeTab === "settings" ? (
        <div className="space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[var(--ink)]">
                  Gmail Integration
                </h2>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Connect your Gmail account via official Google OAuth 2.0 (read-only access). OpportunityHub never asks for your password and never sends emails automatically.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                disabled={!gmailConfigured || connecting}
                onClick={handleConnectGmail}
              >
                {connecting ? "Redirecting to Google..." : "Connect Gmail"}
              </Button>
            </div>

            {!gmailConfigured ? (
              <InlineStatus
                variant="info"
                title="Google OAuth not configured"
                message="Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI in frontend/web/.env to enable Gmail connection."
              />
            ) : null}
          </Card>

          <Card className="p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--ink)]">
              Connected Accounts ({accounts.length})
            </h3>

            {accounts.length === 0 ? (
              <EmptyState
                title="No email accounts connected"
                description="Connect your Gmail account above to start tracking employer responses."
              />
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {accounts.map((account) => (
                  <li
                    key={account.id}
                    className="py-4 first:pt-1 last:pb-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--ink)] truncate">
                          {account.emailAddress}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium capitalize ${statusBadgeClasses(
                            account.connectionStatus
                          )}`}
                        >
                          {account.connectionStatus}
                        </span>
                        <span className="text-[11px] uppercase tracking-wide text-[var(--ink-muted)]">
                          {account.provider}
                        </span>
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

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={refreshingId === account.id}
                        onClick={() => handleRefreshAccount(account.id)}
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
          </Card>
        </div>
      ) : null}

      <ConfirmDialog
        open={disconnectTarget !== null}
        title="Disconnect Gmail account?"
        description={
          disconnectTarget
            ? `This will revoke OpportunityHub's access to ${disconnectTarget.emailAddress} and delete stored connection credentials and any imported email data.`
            : ""
        }
        confirmLabel="Disconnect & Delete"
        destructive
        busy={disconnectBusy}
        onConfirm={handleConfirmDisconnect}
        onCancel={() => {
          if (!disconnectBusy) setDisconnectTarget(null);
        }}
      />
    </div>
  );
}
