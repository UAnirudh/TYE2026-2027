"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Textarea } from "@civiclayer/ui";

/**
 * Applicants move an INCOMPLETE application back to intake after uploading the
 * missing material. The server independently requires a new response/upload.
 */
export function ApplicationResubmit({ permitId }: { permitId: string }) {
  const router = useRouter();
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/transition`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ trigger: "applicant.resubmit", reason: note.trim() }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The application could not be resubmitted.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2 border-t border-warning/20 pt-3">
      <Field label="What did you add or correct?" htmlFor="resubmit-note" required>
        <Textarea
          id="resubmit-note"
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Uploaded the missing floor plan and updated the scope description."
        />
      </Field>
      {error ? (
        <p role="alert" className="rounded border border-danger/20 bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button size="sm" variant="primary" onClick={() => void submit()} loading={busy} disabled={note.trim().length < 10}>
          Resubmit for intake
        </Button>
      </div>
      <p className="text-2xs text-warning">
        The server checks that a new upload or correction response exists. Intake staff still decide whether the package is
        complete.
      </p>
    </div>
  );
}
