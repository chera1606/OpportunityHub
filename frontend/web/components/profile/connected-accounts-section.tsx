"use client";

import { useState } from "react";
import {
  getSocialProviders,
  type SocialProviderConfig,
  type SocialProviderId,
} from "@/lib/auth/social-providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Section } from "@/components/ui/section";
import { StatusPill } from "@/components/ui/status-pill";

export interface ConnectedAccountStatus {
  id: SocialProviderId;
  connected: boolean;
  handle?: string;
}

function providerGlyph(id: SocialProviderId): string {
  return id === "github" ? "GH" : "G";
}

export function ConnectedAccountsSection({
  accounts = [],
  providersOverride,
  onDisconnect,
}: {
  accounts?: ConnectedAccountStatus[];
  providersOverride?: SocialProviderConfig[];
  onDisconnect?: (id: SocialProviderId) => void;
}) {
  const providers = providersOverride ?? getSocialProviders();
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
              className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] font-mono text-[11px] font-semibold text-[var(--ink-secondary)]"
                >
                  {providerGlyph(provider.id)}
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--ink)]">
                      {provider.providerName}
                    </span>
                    {!provider.enabled ? (
                      <Badge tone="dashed">Coming soon</Badge>
                    ) : isConnected ? (
                      <StatusPill token="MATCHED" label="Connected" />
                    ) : (
                      <Badge tone="neutral">Not connected</Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-[var(--ink-muted)]">
                    {isConnected
                      ? account?.handle || "Linked to your account"
                      : provider.enabled
                        ? "Available as a sign-in method"
                        : "OAuth provider is not enabled yet"}
                  </p>
                </div>
              </div>

              {isConnected ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="min-h-[44px] sm:min-h-[36px]"
                  onClick={() => setDisconnectTarget(provider.id)}
                >
                  Disconnect
                </Button>
              ) : provider.enabled ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="min-h-[44px] sm:min-h-[36px]"
                  onClick={() => {
                    setFeedback(
                      `Use the ${provider.providerName} button on sign-in to link your account.`
                    );
                  }}
                >
                  Connect
                </Button>
              ) : null}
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
