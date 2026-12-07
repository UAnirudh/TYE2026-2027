"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Button, Field, Input } from "@civiclayer/ui";
import { isSafeInternalPath } from "@civiclayer/contracts";

const DEMO_ACCOUNTS = [
  { email: "dana.whitfield@cedarbrook.gov", label: "Municipality administrator" },
  { email: "priya.raman@cedarbrook.gov", label: "Plan reviewer" },
  { email: "tasha.brooks@cedarbrook.gov", label: "Permit technician" },
  { email: "elena.ortiz@cedarbrook.gov", label: "Inspector" },
  { email: "jordan.reyes@example.com", label: "Applicant" },
  { email: "maya.chen@brightwater.gov", label: "Brightwater administrator" },
  { email: "noah.patel@example.com", label: "Brightwater applicant" },
  { email: "alex.chen@civiclayer.example", label: "Platform operator" },
];

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const [email, setEmail] = React.useState("dana.whitfield@cedarbrook.gov");
  const [password, setPassword] = React.useState("Demo!Passw0rd");
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, redirectTo: next ?? undefined }),
      });
      const data = (await response.json()) as { redirectTo?: string; error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "Sign-in failed.");
        return;
      }
      router.push(isSafeInternalPath(data.redirectTo) ? data.redirectTo : "/staff/dashboard");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check that the app is running.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-7 lg:hidden">
        <span className="text-base font-semibold">CivicLayer</span>
      </div>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Sign in</h1>
      <p className="mt-1.5 text-sm text-ink-muted">Use a demonstration account or your own credentials.</p>

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <Field label="Work email" htmlFor="email" required>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>
        <Field label="Password" htmlFor="password" required>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="pr-10"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            </button>
          </div>
        </Field>
        {error ? (
          <p role="alert" className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" className="w-full" loading={loading} size="lg">
          Sign in <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </form>

      <div className="mt-5 flex items-center justify-between text-xs">
        <Link href="/forgot-password" className="text-brand hover:underline">
          Forgot password?
        </Link>
        <Link href="/signup" className="text-ink-muted hover:text-ink">
          Create an applicant account
        </Link>
      </div>

      <div className="mt-8 rounded-card border border-line bg-surface-2/60 p-3">
        <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Demonstration accounts</p>
        <p className="mt-1 text-xs text-ink-muted">
          Password <code className="rounded bg-surface px-1 py-0.5 font-mono text-[11px]">Demo!Passw0rd</code>
        </p>
        <ul className="mt-2 space-y-1">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email}>
              <button
                type="button"
                onClick={() => {
                  setEmail(account.email);
                  setPassword("Demo!Passw0rd");
                }}
                className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-xs text-ink-muted transition-colors hover:bg-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                <span className="truncate font-mono text-[11px]">{account.email}</span>
                <span className="shrink-0 text-2xs text-ink-subtle">{account.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-4 text-2xs leading-relaxed text-ink-subtle">
        Fictional demonstration data. Do not enter real personal information or real government documents.
      </p>
    </div>
  );
}
