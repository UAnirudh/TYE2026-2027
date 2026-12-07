"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { Button, Field, Input } from "@civiclayer/ui";

export function ApplicationSubmit({ permitId, applicantName }: { permitId: string; applicantName: string }) {
  const router = useRouter();
  const [declared, setDeclared] = React.useState(false);
  const [signature, setSignature] = React.useState(applicantName);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit() {
    if (!declared || signature.trim().length < 3) {
      setError("Acknowledge the declaration and type your full name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/transition`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          trigger: "applicant.submit",
          declaration: {
            text: "I declare that the information and documents I am submitting are true and complete to the best of my knowledge. I understand that submitting this application does not grant approval or permission to begin work.",
            signatureName: signature.trim(),
          },
        }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The application could not be submitted.");
        return;
      }
      router.push(`/portal/applications/${permitId}?submitted=1`);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-card border border-brand/25 bg-brand-soft/30 p-3">
      <p className="text-sm font-semibold text-ink">This is still a draft</p>
      <p className="mt-0.5 text-xs text-ink-muted">
        Add your documents, then submit when you are ready. Submitting starts the review clock, but it does not grant approval
        or permission to begin work.
      </p>
      <div className="mt-3 max-w-sm">
        <Field label="Signature (type your full name)" htmlFor="draft-signature" required>
          <Input id="draft-signature" value={signature} onChange={(event) => setSignature(event.target.value)} />
        </Field>
      </div>
      <label className="mt-2 flex items-start gap-2 text-xs text-ink">
        <input type="checkbox" checked={declared} onChange={(event) => setDeclared(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-line-strong text-brand" />
        I declare the information and documents are true and complete to the best of my knowledge.
      </label>
      {error ? <p role="alert" className="mt-2 text-xs text-danger">{error}</p> : null}
      <Button className="mt-2" size="sm" variant="primary" onClick={() => void submit()} loading={busy} disabled={!declared}>
        <Send className="h-3.5 w-3.5" aria-hidden /> Submit for review
      </Button>
    </div>
  );
}
