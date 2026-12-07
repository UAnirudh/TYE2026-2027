"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Send, Wrench } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Input,
  SeverityBadge,
  Textarea,
} from "@civiclayer/ui";

interface ConfirmedFinding {
  id: string;
  title: string;
  severity: string;
}

export function CorrectionComposer({ permitId, findings }: { permitId: string; findings: ConfirmedFinding[] }) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<string[]>(findings.map((finding) => finding.id));
  const [summary, setSummary] = React.useState(
    "The plans need revisions before review can continue. Each item below cites the applicable requirement.",
  );
  const [dueInDays, setDueInDays] = React.useState(14);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/corrections`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ findingIds: selected, summary, dueInDays }),
      });
      const data = (await response.json()) as { noticeNumber?: string; error?: { message: string }; transitioned?: boolean };
      if (!response.ok) {
        setError(data.error?.message ?? "The notice could not be created.");
        return;
      }
      setMessage(`${data.noticeNumber} sent${data.transitioned ? "; the permit moved to Corrections required" : ""}.`);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Compose correction notice</CardTitle>
          <p className="mt-0.5 text-xs text-ink-muted">
            Only findings you confirmed or modified can be sent. Sending notifies the applicant and moves the permit into
            Corrections required when the lifecycle allows it.
          </p>
        </div>
        <Wrench className="h-4 w-4 text-ink-subtle" aria-hidden />
      </CardHeader>
      <CardContent className="space-y-3">
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-ink">Findings to include</legend>
          <div className="space-y-1.5">
            {findings.map((finding) => (
              <label key={finding.id} className="flex items-start gap-2 rounded border border-line px-2.5 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={selected.includes(finding.id)}
                  onChange={(event) =>
                    setSelected((current) =>
                      event.target.checked ? [...current, finding.id] : current.filter((id) => id !== finding.id),
                    )
                  }
                  className="mt-0.5 h-3.5 w-3.5 rounded border-line-strong text-brand focus-visible:ring-2 focus-visible:ring-brand/40"
                  aria-label={finding.title}
                />
                <span className="flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <SeverityBadge severity={finding.severity} />
                    <span className="font-medium text-ink">{finding.title}</span>
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Notice summary" htmlFor="correction-summary" required>
          <Textarea
            id="correction-summary"
            rows={3}
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Response due (days)" htmlFor="correction-due">
            <Input
              id="correction-due"
              type="number"
              min={3}
              max={60}
              value={dueInDays}
              onChange={(event) => setDueInDays(Number(event.target.value))}
            />
          </Field>
        </div>
        {error ? <p role="alert" className="rounded border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p> : null}
        {message ? <p role="status" className="rounded border border-success/20 bg-success-soft px-3 py-2 text-xs text-success">{message}</p> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="primary" onClick={() => void submit()} loading={busy} disabled={selected.length === 0 || summary.trim().length < 10}>
            <Send className="h-3.5 w-3.5" aria-hidden /> Send correction notice
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
