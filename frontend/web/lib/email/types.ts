export const EMAIL_PROVIDERS = ["gmail"] as const;
export type EmailProviderId = (typeof EMAIL_PROVIDERS)[number];

export const EMAIL_CONNECTION_STATUSES = [
  "connected",
  "expired",
  "revoked",
  "error",
  "disconnected",
] as const;
export type EmailConnectionStatus = (typeof EMAIL_CONNECTION_STATUSES)[number];

export interface EmailAccountDto {
  id: string;
  userId: string;
  provider: EmailProviderId;
  providerAccountId: string;
  emailAddress: string;
  scopes: string[];
  syncCursor: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  connectionStatus: EmailConnectionStatus;
  tokenExpiresAt: string | null;
  hasRefreshToken: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OAuthTokenSet {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  scope?: string;
  tokenType?: string;
}

export interface EmailProviderProfile {
  providerAccountId: string;
  emailAddress: string;
  historyId?: string | null;
}

export interface EmailProviderClient {
  readonly provider: EmailProviderId;
  isConfigured(): boolean;
  buildAuthorizationUrl(params: {
    state: string;
    codeChallenge?: string;
    loginHint?: string;
  }): string;
  exchangeCodeForTokens(params: {
    code: string;
    codeVerifier?: string;
  }): Promise<OAuthTokenSet>;
  refreshAccessToken(refreshToken: string): Promise<OAuthTokenSet>;
  fetchUserProfile(accessToken: string): Promise<EmailProviderProfile>;
  revokeToken(token: string): Promise<void>;
}
