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
  "h-11 w-full rounded-[11px] border bg-[var(--surface)] dark:bg-[var(--surface-subtle)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] transition-all duration-150 focus:border-[var(--accent)] focus:bg-[var(--surface-muted)] dark:focus:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:shadow-[0_0_0_3.5px] focus-visible:shadow-[color-mix(in_srgb,var(--accent)_12%,transparent)] disabled:opacity-50";

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3 8.5l3.2 3L13 4.5"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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
  const [showSuccess, setShowSuccess] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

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

  // Desktop-only autofocus on first field
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    if (mode === "login") {
      emailRef.current?.focus();
    } else {
      nameRef.current?.focus();
    }
  }, [mode]);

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
        const registerTarget =
          safeReturnTo === "/dashboard" ? "/welcome" : safeReturnTo;
        finishAndRedirect(registerTarget);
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

  const headCopy =
    mode === "login"
      ? {
          kick: "Welcome back",
          title: (
            <>
              Pick up where <em>you left off</em>.
            </>
          ),
          sub: "Your profiles, deadlines and replies are waiting.",
        }
      : {
          kick: "Join the hunt",
          title: (
            <>
              Create your <em>account</em>.
            </>
          ),
          sub: "One verified profile — eligibility checks, deadlines and drafted replies, all on the record.",
        };

  return (
    <div className="ah-wrap bg-[var(--canvas)] text-[var(--ink)]">
      {/* Mobile top strip */}
      <div className="ah-mobile-top fixed top-0 left-0 right-0 z-40 bg-[var(--canvas)]/90 backdrop-blur">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px]"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--accent)] text-[10px] font-bold text-[var(--accent-fg)] font-mono">
            OH
          </span>
          <span>OpportunityHub</span>
        </Link>
        <HomeThemeToggle />
      </div>

      {/* Right: form (first in tab order on mobile via DOM order below) */}
      <main className="ah-side-r flex-1 pt-[64px] lg:pt-0 lg:order-2">
        <div className="ah-form-wrap">
          {showSuccess ? (
            <div className="ah-rise rounded-[12px] border border-[var(--status-matched-border)] bg-[var(--status-matched-bg)] p-6 text-center space-y-3">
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
          ) : (
            /* Login or Sign-up */
            <div className="space-y-4">
              <div className="ah-f-head ah-rise ah-d1">
                <p className="kick">{headCopy.kick}</p>
                <h2>{headCopy.title}</h2>
                <p>{headCopy.sub}</p>
              </div>

              <div className="ah-rise ah-d2">
                <SocialAuthButtons
                  mode={mode}
                  returnTo={safeReturnTo}
                  providersOverride={socialProviders}
                  disabled={submitting}
                  showDivider={false}
                />
              </div>

              <div className="ah-divider ah-rise ah-d2">
                <span>or use email</span>
              </div>

              <div
                className={`ah-tabs ah-rise ah-d3${mode === "register" ? " su" : ""}`}
              >
                <div className="thumb" />
                <button
                  type="button"
                  className={mode === "login" ? "on" : ""}
                  onClick={() => switchMode("login")}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className={mode === "register" ? "on" : ""}
                  onClick={() => switchMode("register")}
                >
                  Create account
                </button>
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
                className="ah-rise ah-d4 flex flex-col gap-3.5"
              >
                {mode === "register" ? (
                  <div className="ah-field">
                    <label htmlFor="auth-name">Full name</label>
                    <div className="ah-in">
                      <input
                        ref={nameRef}
                        id="auth-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        enterKeyHint="next"
                        required
                        placeholder="Sara Bekele"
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
                            : "border-[var(--border-strong)]"
                        }`}
                      />
                    </div>
                    {nameError ? (
                      <FieldErrorLine
                        id="auth-name-error"
                        message={nameError}
                      />
                    ) : null}
                  </div>
                ) : null}

                <div className="ah-field">
                  <label htmlFor="auth-email">Email</label>
                  <div className="ah-in">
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
                      placeholder="you@university.edu"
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
                          : "border-[var(--border-strong)]"
                      }`}
                    />
                  </div>
                  {mode === "register" && !emailError ? (
                    <p
                      id="auth-email-helper"
                      className="mt-1.5 text-xs text-[var(--ink-muted)]"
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

                <div className="ah-field">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="auth-password" className="!mb-0">
                      Password
                    </label>
                    {capsLockOn ? (
                      <span className="font-mono text-[11px] text-[var(--status-confirm-fg)]">
                        Caps Lock is on
                      </span>
                    ) : null}
                  </div>

                  <div className="ah-in">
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
                      placeholder="••••••••"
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
                          : "border-[var(--border-strong)]"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-pressed={showPassword}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      className="eye cursor-pointer absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] px-2.5 rounded-[8px] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
                        className="grid grid-cols-4 gap-1 h-1"
                      >
                        {[1, 2, 3, 4].map((bar) => (
                          <span
                            key={bar}
                            className={`rounded-full transition-colors duration-150 ${
                              strength.score >= bar
                                ? strength.score <= 1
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
                  className="cursor-pointer w-full h-12 rounded-[12px] bg-[var(--accent)] px-5 mt-1.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] shadow-[0_8px_20px_-8px_rgba(22,101,52,0.45)] active:translate-y-[1px] transition-all duration-150 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas)] disabled:opacity-60"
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
                  <span aria-hidden="true">→</span>
                </button>

                <p className="ah-fine ah-rise ah-d5">
                  {mode === "login" ? (
                    <>
                      You stay in control. Nothing is sent without you.
                    </>
                  ) : (
                    <>
                      By creating an account you agree to the{" "}
                      <Link
                        href="/terms"
                        className="text-[var(--accent)] font-semibold"
                      >
                        Terms
                      </Link>{" "}
                      and{" "}
                      <Link
                        href="/privacy"
                        className="text-[var(--accent)] font-semibold"
                      >
                        Privacy Policy
                      </Link>
                      .
                    </>
                  )}
                </p>
              </form>
            </div>
          )}

          <div aria-live="polite" className="sr-only">
            {liveStatus}
          </div>

          <div className="ah-form-foot ah-rise ah-d5">
            <span>© 2026 OpportunityHub</span>
          </div>
        </div>
      </main>

      {/* Left: sage brand panel (desktop) */}
      <aside className="ah-side lg:order-1">
        <div className="ah-top ah-rise ah-d1">
          <Link
            href="/"
            className="bmk inline-flex h-[30px] w-[30px] items-center justify-center rounded-[8px] bg-[var(--accent)] text-[10.5px] font-semibold text-white font-mono"
            aria-label="OpportunityHub home"
          >
            OH
          </Link>
          <span className="nm">OpportunityHub</span>
          <span className="tag">for every job &amp; opportunity hunt</span>
          <div className="ml-auto flex items-center gap-3">
            <Link
              href="/"
              className="text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[6px] px-1"
            >
              ← Home
            </Link>
            <HomeThemeToggle />
          </div>
        </div>

        <div className="ah-mid">
          <p className="kick ah-rise ah-d2">Upload once. We hunt for you.</p>
          <h1 className="ah-rise ah-d3">
            Your CV in.
            <br />
            <em>Matches out.</em>
          </h1>
          <p className="ah-rise ah-d4">
            Upload your CV or transcript — we scan job boards, Telegram and
            scholarships, then check every posting against your profile and
            show you only what you actually qualify for.
          </p>
          <div className="ah-pts ah-rise ah-d4">
            <span>
              <CheckIcon />
              Only confirmed profile data is used
            </span>
            <span>
              <CheckIcon />
              Every verdict quotes its source
            </span>
            <span>
              <CheckIcon />
              Nothing sends without you
            </span>
          </div>

          <div className="ah-lens-scene" aria-hidden="true">
            <span className="star" style={{ left: "6%", top: "16%" }} />
            <span className="star g" style={{ left: "18%", top: "70%" }} />
            <span className="star" style={{ left: "80%", top: "12%" }} />
            <span className="star g" style={{ left: "90%", top: "64%" }} />
            <span className="star" style={{ left: "60%", top: "84%" }} />
            <span className="star" style={{ left: "30%", top: "6%" }} />
            <div className="ah-lens">
              <div className="ret" />
              <div className="rim" />
              <div className="glass">
                <div className="glare" />
                <div className="vcard">
                  <div className="vt">
                    <b>Acme · Data Intern</b>
                    <span>Eligible</span>
                  </div>
                  <div className="vr">
                    &ldquo;Must be enrolled in a degree program&rdquo; —{" "}
                    <i>matches</i> BSc CS, Year 3
                  </div>
                </div>
              </div>
              <div className="handle" />
            </div>
            <span className="ah-lens-tag">
              fig. 01 — eligibility verdict, evidence cited
            </span>
          </div>
        </div>

        <div className="ah-bot ah-rise ah-d5">
          <span className="dots">
            <i />
            <i />
            <i />
          </span>
          <span>telegram · rss · any link you paste</span>
        </div>
      </aside>
    </div>
  );
}
