"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, BrowserApiError } from "@/lib/api-browser";
import { Button } from "@/components/ui/button";
import { FormField, UI_INPUT_CLASS } from "@/components/ui/form-field";
import { InlineStatus } from "@/components/ui/inline-status";
import { Tabs } from "@/components/ui/tabs";

type AuthMode = "login" | "register";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body =
        mode === "login"
          ? { email, password, clientType: "web" }
          : { name, email, password, clientType: "web" };

      await apiFetch(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof BrowserApiError) {
        setError(err.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-7 space-y-5">
      <Tabs<AuthMode>
        ariaLabel="Authentication mode"
        variant="segmented"
        activeTab={mode}
        onChange={(next) => {
          setMode(next);
          setError(null);
        }}
        items={[
          { id: "login", label: "Sign In" },
          { id: "register", label: "Create Account" },
        ]}
      />

      <div>
        <h1 className="text-xl font-semibold text-[var(--ink)]">
          {mode === "login"
            ? "Welcome back"
            : "Create your OpportunityHub account"}
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          {mode === "login"
            ? "Sign in to access matched opportunities, chat, and your pipeline."
            : "Set up your account to start tracking verified opportunities."}
        </p>
      </div>

      {error ? (
        <InlineStatus variant="error" title="Could not sign in" message={error} />
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "register" ? (
          <FormField label="Full Name" htmlFor="name" required>
            <input
              id="name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Abebe Bikila"
              className={UI_INPUT_CLASS}
            />
          </FormField>
        ) : null}

        <FormField label="Email" htmlFor="email" required>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={UI_INPUT_CLASS}
          />
        </FormField>

        <FormField
          label="Password"
          htmlFor="password"
          required
          helperText="At least 8 characters."
        >
          <input
            id="password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            className={UI_INPUT_CLASS}
          />
        </FormField>

        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={submitting}
          className="w-full"
        >
          {submitting
            ? "Please wait..."
            : mode === "login"
              ? "Sign In"
              : "Create Account"}
        </Button>
      </form>
    </div>
  );
}
