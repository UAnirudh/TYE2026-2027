"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button, Field, Input } from "@civiclayer/ui";

export function ForgotPasswordForm() {
  const [email, setEmail] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);
  const [token, setToken] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/auth/password-reset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json()) as { message?: string; developmentResetToken?: string; error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The request could not be sent.");
        return;
      }
      setMessage(data.message ?? "If that address has an account, a reset link has been queued.");
      if (data.developmentResetToken) setToken(data.developmentResetToken);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Reset your password</h1>
      <p className="mt-1.5 text-sm text-ink-muted">Enter the email on your account. We will send a link that expires in one hour.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label="Email" htmlFor="email" required>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        {error ? <p role="alert" className="rounded border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p> : null}
        {message ? (
          <div role="status" className="rounded border border-success/20 bg-success-soft px-3 py-2 text-xs text-success">
            <p>{message}</p>
            {token ? (
              <Link href={`/reset-password?token=${encodeURIComponent(token)}`} className="mt-1 inline-block underline">
                Development only: open the reset link
              </Link>
            ) : null}
          </div>
        ) : null}
        <Button type="submit" variant="primary" className="w-full" loading={loading}>
          Send reset link <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </form>
      <p className="mt-5 text-xs text-ink-muted">
        Remembered it? <Link href="/login" className="text-brand hover:underline">Sign in</Link>
      </p>
    </div>
  );
}

export function ResetPasswordForm() {
  const params = useSearchParams();
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const token = params.get("token") ?? "";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/auth/password-reset", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await response.json()) as { message?: string; error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The password could not be updated.");
        return;
      }
      setMessage(data.message ?? "Password updated. Sign in with your new password.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Reset link missing</h1>
        <p className="mt-2 text-sm text-ink-muted">Open the link from your reset email, or request a new one.</p>
        <Link href="/forgot-password" className="mt-4 inline-block text-sm text-brand hover:underline">Request a new link</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Choose a new password</h1>
      <p className="mt-1.5 text-sm text-ink-muted">Use at least 10 characters that you do not use elsewhere.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label="New password" htmlFor="password" required>
          <Input id="password" type="password" autoComplete="new-password" minLength={10} value={password} onChange={(event) => setPassword(event.target.value)} required />
        </Field>
        <Field label="Confirm password" htmlFor="confirm" required>
          <Input id="confirm" type="password" autoComplete="new-password" minLength={10} value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
        </Field>
        {error ? <p role="alert" className="rounded border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p> : null}
        {message ? (
          <div role="status" className="rounded border border-success/20 bg-success-soft px-3 py-2 text-xs text-success">
            {message} <Link href="/login" className="underline">Sign in</Link>
          </div>
        ) : null}
        <Button type="submit" variant="primary" className="w-full" loading={loading}>Update password</Button>
      </form>
    </div>
  );
}
