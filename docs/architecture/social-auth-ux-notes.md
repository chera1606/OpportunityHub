# Social Sign-In Security & UX Notes (Google & GitHub)

This document defines the backend requirements for wiring Google and GitHub sign-in to the existing frontend seam in `frontend/web/lib/auth/social-providers.ts`.

## 1. OAuth Flow & Redirect Security
- **Authorization Code + PKCE**: Use standard OAuth 2.0 Authorization Code flow with PKCE (`S256`) and a cryptographically random, single-use `state` parameter bound to the browser session/cookie.
- **HTTPS & Allow-List**: Require HTTPS for all production callbacks and enforce a strict server-side redirect URI allow-list.
- **`returnTo` Validation**: Reuse `sanitizeReturnTo` (same-origin relative path only, rejecting `//`, `\`, and external protocols) before redirecting after callback.

## 2. Email Verification & Account Linking
- **Verified Email Required**: Only trust a provider email when the provider explicitly marks it verified (`email_verified === true` on Google; primary + `verified === true` on GitHub `/user/emails`).
- **No Auto-Merge on Unverified Email**: Never merge an OAuth login into an existing password account automatically if the email is unverified (prevents account takeover).
- **Explicit Account Linking**: When a matching verified password account already exists and explicit linking is not enabled, redirect back to `/login?oauth_error=account_exists_link&provider=<Provider>` so the user signs in with their password first and links the provider from `/profile`.

## 3. Session Parity & Scopes
- **Unified Session Issuance**: Issue sessions through the existing `createAuthSession` + `buildAuthResponse` mechanism (`HttpOnly` cookie for web, `Bearer` token support for mobile/Telegram) so tenant isolation and guardrails remain unchanged.
- **Minimal Scopes**:
  - **Google**: `openid email profile` only (avoids restricted-scope verification).
  - **GitHub**: `read:user user:email` only. Repository access for any future GitHub evidence matcher must be requested as a separate, explicit later consent.

## 4. Account Unlinking, Rate Limiting & Auditing
- **Minimum Sign-In Method Rule**: Reject unlinking a provider if the user has no password hash and no other linked provider.
- **Rate Limiting & Audit Logging**: Apply rate limits on `/api/auth/oauth/*/start` and `/callback`, and log auth events (provider, user ID, outcome) without persisting raw provider access/refresh tokens unless a specific feature requires them.

## 5. Provider App Setup Checklist
- **Google Cloud Console**: Configure OAuth consent screen (External, basic `openid`/`email`/`profile` scopes), add local (`http://localhost:3000/api/auth/oauth/google/callback`) and production callback URLs.
- **GitHub Developer Settings**: Create OAuth App with local and production callback URLs (`/api/auth/oauth/github/callback`).
- **Frontend Flags**: Set `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true` / `NEXT_PUBLIC_AUTH_GITHUB_ENABLED=true` once endpoints are live.
