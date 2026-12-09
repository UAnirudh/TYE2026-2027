"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Loader2 } from "lucide-react";
import { Button } from "@civiclayer/ui";

export function CompletenessRunner({
  permitId,
  hasResult,
  enabled,
  disabledReason,
}: {
  permitId: string;
  hasResult: boolean;
  enabled: boolean;
  disabledReason?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/completeness`, { method: "POST" });
      const body = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        setError(body.error?.message ?? "The completeness check did not run.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => void run()} disabled={!enabled || busy} aria-busy={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ClipboardCheck className="h-4 w-4" aria-hidden />}
          {hasResult ? "Re-run check" : "Run completeness check"}
        </Button>
        <p className="text-2xs text-ink-subtle">
          Reads stored answers and documents. Does not change the application or make a decision.
        </p>
      </div>
      {!enabled && disabledReason ? (
        <p className="text-2xs text-ink-subtle">{disabledReason}</p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
