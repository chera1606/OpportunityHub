"use client";

import { useState } from "react";
import {
  getSocialProviders,
  type SocialProviderId,
} from "@/lib/auth/social-providers";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Section } from "@/components/ui/section";

export interface ConnectedAccountStatus {
  id: SocialProviderId;
  connected: boolean;
  handle?: string;
}

export function ConnectedAccountsSection({
  accounts = [],
  onDisconnect,
}: {
  accounts?: ConnectedAccountStatus[];
  onDisconnect?: (id: SocialProviderId) => void;
}) {
  const providers = getSocialProviders();
  const [disconnectTarget, setDisconnectTarget] =
    useState<SocialProviderId | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const targetProvider = providers.find((p) => p.id === disconnectTarget);

  return (
    <Section
      title="Connected accounts"
      helperText="Link Google or GitHub for faster sign-in. You must always keep at least one sign-in method."
    >
      <div className="divide-y divide-[var(--border)] rounded-[8px] border border-[var(--border)] bg-[var(--canvas)]">
        {providers.map((provider) => {
          const account = accountMap.get(provider.id);
          const isConnected = Boolean(provider.enabled && account?.connected);

          return (
            <div
              key={provider.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-[var(--ink)]">
                    {provider.providerName}
                  </span>
                  {!provider.enabled ? (
                    <span className="rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-muted)]">
                      Coming soon
                    </span>
                  ) : isConnected ? (
                    <span className="rounded-[4px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--status-matched-fg)]">
                      Connected
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-[var(--ink-muted)]">
                  {isConnected
                    ? account?.handle || "Linked to your account"
                    : "Not connected"}
                </p>
              </div>

              {isConnected ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDisconnectTarget(provider.id)}
                >
                  Disconnect
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  aria-disabled={!provider.enabled}
                  onClick={() => {
                    if (!provider.enabled) {
                      setFeedback(
                        `Connecting ${provider.providerName} is coming soon.`
                      );
                    }
                  }}
                >
                  Connect
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {feedback ? (
        <p className="mt-2 text-xs text-[var(--ink-muted)]" aria-live="polite">
          {feedback}
        </p>
      ) : null}

      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        title={`Disconnect ${targetProvider?.providerName ?? "account"}?`}
        description="Make sure you still have a password or another connected sign-in method. You must keep at least one sign-in method on your account."
        confirmLabel="Disconnect"
        cancelLabel="Cancel"
        destructive
        onCancel={() => setDisconnectTarget(null)}
        onConfirm={() => {
          if (disconnectTarget && onDisconnect) {
            onDisconnect(disconnectTarget);
          }
          setDisconnectTarget(null);
        }}
      />
    </Section>
  );
}
