"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { Button, Checkbox, Field, Select, Textarea } from "@civiclayer/ui";

const RESULTS = [
  { value: "passed", label: "Passed" },
  { value: "failed", label: "Failed" },
  { value: "partially_completed", label: "Partially completed" },
  { value: "additional_information_required", label: "Additional information required" },
  { value: "cancelled", label: "Cancelled" },
];

export function InspectionResultForm({
  inspectionId,
  defaultResult,
  defaultNotes,
  isFinal,
  canAmend,
}: {
  inspectionId: string;
  defaultResult?: string | null;
  defaultNotes?: string | null;
  isFinal: boolean;
  canAmend: boolean;
}) {
  const router = useRouter();
  const [result, setResult] = React.useState(defaultResult ?? "passed");
  const [notes, setNotes] = React.useState(defaultNotes ?? "");
  const [workMatches, setWorkMatches] = React.useState(false);
  const [siteSafe, setSiteSafe] = React.useState(false);
  const [corrections, setCorrections] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const locked = isFinal && !canAmend;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const response = await fetch(`/api/v1/inspections/${inspectionId}/result`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          result,
          notes: notes.trim(),
          checklist: {
            "work matches approved plans": workMatches,
            "site safe and accessible": siteSafe,
            "corrections required": corrections,
          },
        }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The result could not be recorded.");
        return;
      }
      setSuccess(isFinal ? "Final result amended. The change is in the audit log." : "Result recorded and the applicant notified.");
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }

  if (locked) {
    return (
      <div className="rounded-md border border-line bg-surface-2 px-3 py-2.5 text-xs text-ink-muted">
        This result is final. Only a municipal administrator can amend a finalised inspection result, and every amendment
        is recorded in the audit trail.
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Official result" htmlFor="result" required>
          <Select id="result" value={result} onChange={(event) => setResult(event.target.value)} required>
            {RESULTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="What did you observe?" htmlFor="result-notes" required>
        <Textarea
          id="result-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          required
          minLength={5}
          maxLength={5000}
          placeholder="Record the conditions you observed, the work inspected, and anything the applicant must correct."
        />
      </Field>
      <fieldset className="space-y-2 rounded-md border border-line p-3">
        <legend className="px-1 text-2xs font-medium uppercase tracking-wide text-ink-subtle">Checklist</legend>
        <Checkbox
          label="Work matches the approved drawings"
          checked={workMatches}
          onChange={(event) => setWorkMatches(event.target.checked)}
        />
        <Checkbox
          label="Site is safe and accessible"
          checked={siteSafe}
          onChange={(event) => setSiteSafe(event.target.checked)}
        />
        <Checkbox
          label="Corrections are required before the next phase"
          checked={corrections}
          onChange={(event) => setCorrections(event.target.checked)}
        />
      </fieldset>
      {isFinal ? (
        <p className="flex items-start gap-1.5 rounded-md border border-warning/20 bg-warning-soft px-2.5 py-2 text-2xs leading-relaxed text-warning">
          <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
          You are amending a finalised result. The previous value is retained in the audit trail; the original result row
          is never deleted.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="rounded-md border border-success/20 bg-success-soft px-3 py-2 text-xs font-medium text-success">
          {success}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" loading={loading} disabled={notes.trim().length < 5}>
          {isFinal ? "Amend final result" : "Record result"}
        </Button>
        <span className="text-2xs text-ink-subtle">
          Recording a result does not complete or close the permit. Completion is a separate decision.
        </span>
      </div>
    </form>
  );
}
