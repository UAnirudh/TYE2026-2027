"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Button, Field, Input } from "@civiclayer/ui";

export function SignupForm() {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [accepted, setAccepted] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [verificationUrl, setVerificationUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!accepted) {
      setError("You must accept the demonstration terms.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/v1/auth/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, password, municipalitySlug: "cedarbrook" }),
      });
      const data = (await response.json()) as {
        redirectTo?: string;
        developmentVerificationUrl?: string;
        error?: { message: string };
      };
      if (!response.ok) {
        setError(data.error?.message ?? "The account could not be created.");
        return;
      }
      if (data.developmentVerificationUrl) setVerificationUrl(data.developmentVerificationUrl);
      else router.push(data.redirectTo ?? "/portal/dashboard");
    } catch {
      setError("Could not reach the server. Check that the app is running.");
    } finally {
      setLoading(false);
    }
  }

  if (verificationUrl) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Check your email</h1>
        <p className="mt-2 text-sm text-ink-muted">
          We created your account and queued a verification email. In this local demonstration the message is captured by the
          development mail adapter rather than sent.
        </p>
        <a href={verificationUrl} className="mt-4 inline-flex items-center gap-1 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-strong">
          Verify email in this demo <ArrowRight className="h-4 w-4" aria-hidden />
        </a>
        <p className="mt-4 text-xs text-ink-subtle">
          Already verified? <Link href="/portal/dashboard" className="text-brand hover:underline">Go to your portal</Link>.
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Create an applicant account</h1>
      <p className="mt-1.5 text-sm text-ink-muted">
        For residents, contractors, and agents applying to the fictional City of Cedarbrook.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <Field label="Full name" htmlFor="name" required>
          <Input id="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
        </Field>
        <Field label="Email" htmlFor="email" required>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label="Password" htmlFor="password" required hint="At least 10 characters. Use a unique passphrase.">
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={10}
              className="pr-10"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            </button>
          </div>
        </Field>
        <label className="flex items-start gap-2 text-xs text-ink-muted">
          <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-line-strong text-brand" />
          I understand this is a demonstration environment with fictional data, and I will not upload real personal
          information or government records.
        </label>
        {error ? <p role="alert" className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{error}</p> : null}
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
          Create account <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </form>
      <p className="mt-5 text-xs text-ink-muted">
        Already have an account? <Link href="/login" className="text-brand hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
