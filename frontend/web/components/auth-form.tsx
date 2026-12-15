"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import { clearCrossUserClientState } from "@/lib/auth/client-isolation";
import {
  getPasswordStrength,
  mapAuthServerError,
  sanitizeReturnTo,
  validateEmailField,
  validateNameField,
  validatePasswordField,
} from "@/lib/auth/auth-validation";
import {
  mapOAuthCallbackError,
  type SocialProviderConfig,
} from "@/lib/auth/social-providers";
import { AuthScenePanel } from "@/components/auth/auth-scene-panel";
import { SocialAuthButtons } from "@/components/auth/social-auth-buttons";
import { HomeThemeToggle } from "@/components/home/theme-toggle";
import { InlineStatus } from "@/components/ui/inline-status";

type AuthMode = "login" | "register";

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function readReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function FieldErrorLine({ id, message }: { id: string; message: string }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex items-start gap-1.5 text-xs font-medium text-[var(--status-missing-fg)]"
    >
      <svg
        className="h-3.5 w-3.5 shrink-0 mt-0.5"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.7}
        aria-hidden="true"
      >
        <circle cx="8" cy="8" r="6" />
        <path d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4" strokeLinecap="round" />
      </svg>
      <span>{message}</span>
    </p>
  );
}

const INPUT_CLASS =
  "h-12 w-full rounded-[8px] border bg-[var(--surface)] px-3.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-muted)] transition-colors duration-150 focus:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas)] disabled:opacity-50";

export function AuthForm({
  initialMode = "login",
  returnTo,
  oauthError,
  oauthProvider = "Google",
  sessionExpired = false,
  socialProviders,
}: {
  initialMode?: AuthMode;
  returnTo?: string | null;
  oauthError?: string | null;
  oauthProvider?: string;
  sessionExpired?: boolean;
  socialProviders?: SocialProviderConfig[];
}) {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    readReducedMotion,
    () => false
  );

  const safeReturnTo = sanitizeReturnTo(returnTo);

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [showSuccess, setShowSuccess] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  const [targetRole, setTargetRole] = useState("");
  const [graduationYear, setGraduationYear] = useState("");

  const [touched, setTouched] = useState<{
    name: boolean;
    email: boolean;
    password: boolean;
  }>({ name: false, email: false, password: false });
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isNetworkError, setIsNetworkError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const roleRef = useRef<HTMLInputElement>(null);

  // Desktop-only autofocus on first field
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    if (mode === "login") {
      emailRef.current?.focus();
    } else if (signupStep === 1) {
      nameRef.current?.focus();
    } else {
      roleRef.current?.focus();
    }
  }, [mode, signupStep]);

  const nameError =
    mode === "register" && (touched.name || submittedOnce)
      ? validateNameField(name)
      : null;
  const emailError =
    touched.email || submittedOnce ? validateEmailField(email) : null;
  const passwordError =
    touched.password || submittedOnce
      ? validatePasswordField(password, mode)
      : null;

  const strength = getPasswordStrength(password);
  const oauthBanner = mapOAuthCallbackError(oauthError, oauthProvider);

  function switchMode(next: AuthMode) {
    setMode(next);
    setSignupStep(1);
    setServerError(null);
    setIsNetworkError(false);
    setSubmittedOnce(false);
    setTouched({ name: false, email: false, password: false });
    setLiveStatus("");
  }

  function handlePasswordKey(e: KeyboardEvent<HTMLInputElement>) {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  }

  function finishAndRedirect(destination: string) {
    clearCrossUserClientState();
    setLiveStatus("Signed in. Redirecting to your workspace.");
    if (!prefersReducedMotion) {
      setShowSuccess(true);
    }
    window.location.assign(destination);
  }

  async function submitCredentials() {
    setServerError(null);
    setIsNetworkError(false);
    setSubmittedOnce(true);

    const errName = mode === "register" ? validateNameField(name) : null;
    const errEmail = validateEmailField(email);
    const errPassword = validatePasswordField(password, mode);

    if (errName || errEmail || errPassword) {
      setLiveStatus("Please fix the highlighted fields.");
      if (errName) {
        nameRef.current?.focus();
      } else if (errEmail) {
        emailRef.current?.focus();
      } else if (errPassword) {
        passwordRef.current?.focus();
      }
      return;
    }

    if (submitting) return;
    setSubmitting(true);
    setLiveStatus(
      mode === "login" ? "Signing in..." : "Creating your account..."
    );

    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body =
        mode === "login"
          ? { email, password, clientType: "web" }
          : { name, email, password, clientType: "web" };

      await apiFetch(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (mode === "register") {
        setSignupStep(2);
        setLiveStatus("Account created. Optional step: add your target role.");
      } else {
        finishAndRedirect(safeReturnTo);
      }
    } catch (err) {
      if (err instanceof BrowserApiError) {
        setServerError(
          mapAuthServerError(err.status, err.code, err.message, mode)
        );
      } else {
        setIsNetworkError(true);
        setServerError(
          "Couldn't reach the server. Check your connection and try again."
        );
      }
      setLiveStatus("Could not complete sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStep1Submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitCredentials();
  }

  async function handleStep2Submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);

    const parsedYear = Number.parseInt(graduationYear.trim(), 10);
    const payload: Record<string, unknown> = {};
    if (targetRole.trim()) payload.targetRole = targetRole.trim();
    if (!Number.isNaN(parsedYear) && parsedYear >= 2020 && parsedYear <= 2035) {
      payload.graduationYear = parsedYear;
    }

    const registerTarget = safeReturnTo === "/dashboard" ? "/welcome" : safeReturnTo;
    try {
      if (Object.keys(payload).length > 0) {
        await apiFetch("/api/profile", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      }
      finishAndRedirect(registerTarget);
    } catch {
      finishAndRedirect(registerTarget);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100svh] flex flex-col lg:flex-row bg-[var(--canvas)] text-[var(--ink)]">
      {/* Mobile (<1024px) 120px Deep-Ink Header Strip */}
      <header className="lg:hidden min-h-[120px] bg-[var(--ink-panel)] text-[var(--ink-panel-fg)] px-5 py-4 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[var(--ink-panel-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-panel-fg)] rounded-[6px]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ink-panel-frame)] bg-white/10 text-xs font-bold text-[var(--ink-panel-fg)]">
              OH
            </span>
            <span>OpportunityHub</span>
          </Link>

          <div className="flex items-center gap-2">
            <HomeThemeToggle variant="ink" />
            <button
              type="button"
              onClick={() =>
                switchMode(mode === "login" ? "register" : "login")
              }
              className="min-h-[44px] px-2 text-xs font-medium text-[var(--ink-panel-fg)] underline underline-offset-4"
            >
              {mode === "login" ? "Create account" : "Sign in"}
            </button>
          </div>
        </div>

        <p className="font-serif-display text-2xl leading-tight text-[var(--ink-panel-fg)]">
          {mode === "login"
            ? "Know before you apply."
            : "Your profile is the key."}
        </p>
      </header>

      {/* Right 54% Form Panel (first in DOM on desktop so Tab order starts at the form) */}
      <main className="lg:order-2 lg:w-[54%] flex-1 flex flex-col justify-between px-5 py-6 sm:px-8 lg:px-10 lg:py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {/* Top-right contextual switch link (Desktop) */}
        <div className="hidden lg:flex justify-end">
          <button
            type="button"
            onClick={() => switchMode(mode === "login" ? "register" : "login")}
            className="cursor-pointer min-h-[44px] text-sm text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px] px-2"
          >
            {mode === "login" ? (
              <>
                New here?{" "}
                <span className="font-semibold text-[var(--accent)] underline underline-offset-4">
                  Create an account
                </span>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <span className="font-semibold text-[var(--accent)] underline underline-offset-4">
                  Sign in
                </span>
              </>
            )}
          </button>
        </div>

        {/* Centered 400px Form Column */}
        <div className="flex-1 flex items-center justify-center py-2">
          <div className="w-full max-w-[400px] space-y-4">
            {showSuccess ? (
              <div className="rounded-[6px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] p-6 text-center space-y-3">
                <svg
                  className="mx-auto h-10 w-10 text-[var(--status-matched-fg)]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path
                    d="m8.5 12.5 2.5 2.5 4.5-5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <h1 className="font-serif-display text-3xl text-[var(--ink)]">
                  You&apos;re in.
                </h1>
                <p className="text-sm text-[var(--ink-secondary)]">
                  Opening your workspace…
                </p>
              </div>
            ) : mode === "register" && signupStep === 2 ? (
              /* Sign-up Step 2: Optional Target Role & Graduation Year */
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--accent)] font-semibold">
                    OPTIONAL PROFILE DETAILS
                  </p>
                  <h1 className="font-serif-display text-4xl tracking-[-0.02em] text-[var(--ink)]">
                    So we can show your first matches.
                  </h1>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    You can edit or add more details anytime in your profile.
                  </p>
                </div>

                <form onSubmit={handleStep2Submit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="target-role"
                      className="block text-xs font-medium text-[var(--ink)]"
                    >
                      Target role
                    </label>
                    <input
                      ref={roleRef}
                      id="target-role"
                      type="text"
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      placeholder="Software Engineering Intern"
                      enterKeyHint="next"
                      className={`${INPUT_CLASS} border-[var(--border)]`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="grad-year"
                      className="block text-xs font-medium text-[var(--ink)]"
                    >
                      Expected graduation year
                    </label>
                    <input
                      id="grad-year"
                      type="number"
                      inputMode="numeric"
                      min={2020}
                      max={2035}
                      value={graduationYear}
                      onChange={(e) => setGraduationYear(e.target.value)}
                      enterKeyHint="done"
                      className={`${INPUT_CLASS} border-[var(--border)]`}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="cursor-pointer w-full h-[52px] rounded-[8px] bg-[var(--accent)] px-5 text-sm font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] active:translate-y-[1px] transition-all duration-150 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas)] disabled:opacity-60"
                  >
                    {submitting ? (
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin"
                      />
                    ) : null}
                    <span>Continue</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => finishAndRedirect(safeReturnTo)}
                    className="cursor-pointer w-full min-h-[44px] rounded-[8px] text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors duration-150"
                  >
                    Do this later
                  </button>
                </form>
              </div>
            ) : (
              /* Login or Sign-up Step 1 */
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <h1 className="font-serif-display text-4xl sm:text-[42px] leading-[1.05] tracking-[-0.02em] text-[var(--ink)]">
                    {mode === "login"
                      ? "Welcome back."
                      : "Start with your profile."}
                  </h1>
                  <p className="text-base text-[var(--ink-secondary)]">
                    {mode === "login"
                      ? "Pick up where you left off."
                      : "Two minutes. You can edit everything later."}
                  </p>
                </div>

                {sessionExpired ? (
                  <InlineStatus
                    variant="warning"
                    message="Session expired, please sign in again."
                  />
                ) : null}

                {oauthBanner ? (
                  <InlineStatus variant="error" message={oauthBanner} />
                ) : null}

                {serverError ? (
                  <InlineStatus
                    variant="error"
                    message={serverError}
                    actionLabel={isNetworkError ? "Retry" : undefined}
                    onAction={
                      isNetworkError ? () => void submitCredentials() : undefined
                    }
                  />
                ) : null}

                <form
                  onSubmit={handleStep1Submit}
                  noValidate
                  className="space-y-4"
                >
                  {mode === "register" ? (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-name"
                        className="block text-xs font-medium text-[var(--ink)]"
                      >
                        Full name
                      </label>
                      <input
                        ref={nameRef}
                        id="auth-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        enterKeyHint="next"
                        required
                        aria-invalid={Boolean(nameError)}
                        aria-describedby={
                          nameError ? "auth-name-error" : undefined
                        }
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        onBlur={() =>
                          setTouched((prev) => ({ ...prev, name: true }))
                        }
                        className={`${INPUT_CLASS} ${
                          nameError
                            ? "border-[var(--status-missing-fg)]"
                            : "border-[var(--border)]"
                        }`}
                      />
                      {nameError ? (
                        <FieldErrorLine
                          id="auth-name-error"
                          message={nameError}
                        />
                      ) : null}
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-medium text-[var(--ink)]"
                    >
                      Email
                    </label>
                    <input
                      ref={emailRef}
                      id="auth-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete={
                        mode === "login" ? "username" : "email"
                      }
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="next"
                      required
                      aria-invalid={Boolean(emailError)}
                      aria-describedby={
                        emailError
                          ? "auth-email-error"
                          : mode === "register"
                            ? "auth-email-helper"
                            : undefined
                      }
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onBlur={() =>
                        setTouched((prev) => ({ ...prev, email: true }))
                      }
                      className={`${INPUT_CLASS} ${
                        emailError
                          ? "border-[var(--status-missing-fg)]"
                          : "border-[var(--border)]"
                      }`}
                    />
                    {mode === "register" && !emailError ? (
                      <p
                        id="auth-email-helper"
                        className="text-xs text-[var(--ink-muted)]"
                      >
                        We&apos;ll only use this to sign you in.
                      </p>
                    ) : null}
                    {emailError ? (
                      <FieldErrorLine
                        id="auth-email-error"
                        message={emailError}
                      />
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-medium text-[var(--ink)]"
                      >
                        Password
                      </label>
                      {capsLockOn ? (
                        <span className="font-mono text-[11px] text-[var(--status-confirm-fg)]">
                          Caps Lock is on
                        </span>
                      ) : null}
                    </div>

                    <div className="relative">
                      <input
                        ref={passwordRef}
                        id="auth-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={
                          mode === "login"
                            ? "current-password"
                            : "new-password"
                        }
                        enterKeyHint="done"
                        required
                        aria-invalid={Boolean(passwordError)}
                        aria-describedby={
                          passwordError
                            ? "auth-password-error"
                            : mode === "register"
                              ? "auth-password-guide"
                              : undefined
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyUp={handlePasswordKey}
                        onKeyDown={handlePasswordKey}
                        onBlur={() =>
                          setTouched((prev) => ({ ...prev, password: true }))
                        }
                        className={`${INPUT_CLASS} pr-16 ${
                          passwordError
                            ? "border-[var(--status-missing-fg)]"
                            : "border-[var(--border)]"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-pressed={showPassword}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        className="cursor-pointer absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] px-2.5 rounded-[6px] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>

                    {passwordError ? (
                      <FieldErrorLine
                        id="auth-password-error"
                        message={passwordError}
                      />
                    ) : null}

                    {mode === "register" ? (
                      <div
                        id="auth-password-guide"
                        className="pt-1 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={
                              strength.meetsMinLength
                                ? "text-[var(--status-matched-fg)] font-medium"
                                : "text-[var(--ink-muted)]"
                            }
                          >
                            {strength.meetsMinLength ? "✓ " : ""}8+ characters
                          </span>
                          {strength.label ? (
                            <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                              {strength.label}
                            </span>
                          ) : null}
                        </div>
                        <div
                          aria-hidden="true"
                          className="grid grid-cols-3 gap-1 h-1"
                        >
                          {[1, 2, 3].map((bar) => (
                            <span
                              key={bar}
                              className={`rounded-full transition-colors duration-150 ${
                                strength.score >= bar
                                  ? strength.score === 1
                                    ? "bg-[var(--status-missing-fg)]"
                                    : "bg-[var(--accent)]"
                                  : "bg-[var(--border)]"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="cursor-pointer w-full h-[52px] rounded-[8px] bg-[var(--accent)] px-5 text-sm font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] active:translate-y-[1px] transition-all duration-150 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas)] disabled:opacity-60"
                  >
                    {submitting ? (
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin"
                      />
                    ) : null}
                    <span>
                      {mode === "login" ? "Sign in" : "Create account"}
                    </span>
                  </button>

                  {mode === "login" ? (
                    <p className="text-left text-xs text-[var(--ink-muted)]">
                      You stay in control. Nothing is sent without you.
                    </p>
                  ) : (
                    <p className="text-left text-xs text-[var(--ink-muted)]">
                      By creating an account you agree to the{" "}
                      <Link
                        href="/terms"
                        className="underline hover:text-[var(--ink)]"
                      >
                        Terms
                      </Link>{" "}
                      and{" "}
                      <Link
                        href="/privacy"
                        className="underline hover:text-[var(--ink)]"
                      >
                        Privacy Policy
                      </Link>
                      .
                    </p>
                  )}
                </form>

                <SocialAuthButtons
                  mode={mode}
                  returnTo={safeReturnTo}
                  providersOverride={socialProviders}
                  disabled={submitting}
                />
              </div>
            )}

            <div aria-live="polite" className="sr-only">
              {liveStatus}
            </div>
          </div>
        </div>

        {/* Spacer for vertical centering */}
        <div className="hidden lg:block h-6" aria-hidden="true" />
      </main>

      {/* Left 46% Deep-Ink Scene Panel (Desktop >= 1024px) */}
      <aside className="hidden lg:flex lg:order-1 lg:w-[46%] relative bg-[var(--ink-panel)] text-[var(--ink-panel-fg)] min-h-[100svh] p-10 overflow-hidden">
        {/* 24px inset hairline inner frame + <=4% dot texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-6 border border-[var(--ink-panel-frame)]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(250,248,245,0.04) 1px, transparent 0)",
            backgroundSize: "16px 16px",
          }}
        />

        <div className="relative max-w-[680px] mx-auto w-full flex-1 flex flex-col justify-between gap-6">
          {/* Top-left wordmark */}
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[var(--ink-panel-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-panel-fg)] rounded-[6px]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ink-panel-frame)] bg-white/10 text-xs font-bold text-[var(--ink-panel-fg)]">
                OH
              </span>
              <span>OpportunityHub</span>
            </Link>
          </div>

          {/* Center dual-sheet scene */}
          <div className="flex-1 flex items-center justify-center py-2">
            <AuthScenePanel
              mode={mode}
              name={name}
              targetRole={targetRole}
              graduationYear={graduationYear}
            />
          </div>

          {/* Bottom-left headline + caption aligned with bottom-right theme toggle */}
          <div className="space-y-3">
            <p className="max-w-[14ch] font-serif-display text-[40px] xl:text-[48px] leading-[1.05] tracking-[-0.02em] text-[var(--ink-panel-fg)] text-balance">
              {mode === "login"
                ? "Know before you apply."
                : "Your profile is the key."}
            </p>
            <div className="flex items-center justify-between gap-4">
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--ink-panel-muted)]">
                FOR STUDENTS AND RECENT GRADUATES
              </p>
              <div className="shrink-0">
                <HomeThemeToggle variant="ink" />
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
