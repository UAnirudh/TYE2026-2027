"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input } from "@civiclayer/ui";

export function ProfileForm({ name, email, phone, company }: { name: string; email: string; phone: string; company: string }) {
  const router = useRouter();
  const [values, setValues] = React.useState({ name, phone, company });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/v1/portal/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: values.name, phone: values.phone || null, company: values.company || null }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "Your profile could not be saved.");
        return;
      }
      setMessage("Profile saved.");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Full name" htmlFor="profile-name" required>
        <Input id="profile-name" value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} autoComplete="name" />
      </Field>
      <Field label="Email" htmlFor="profile-email" hint="Contact the permit office to change the email on your account.">
        <Input id="profile-email" value={email} readOnly disabled />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Phone" htmlFor="profile-phone">
          <Input id="profile-phone" type="tel" value={values.phone} onChange={(event) => setValues((current) => ({ ...current, phone: event.target.value }))} autoComplete="tel" />
        </Field>
        <Field label="Company or firm" htmlFor="profile-company">
          <Input id="profile-company" value={values.company} onChange={(event) => setValues((current) => ({ ...current, company: event.target.value }))} autoComplete="organization" />
        </Field>
      </div>
      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
      {message ? <p role="status" className="text-xs text-success">{message}</p> : null}
      <Button type="submit" variant="primary" loading={busy}>Save profile</Button>
    </form>
  );
}
