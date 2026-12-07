"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button, Textarea } from "@civiclayer/ui";

/** Staff acceptance of one correction response. It never changes permit status. */
export function CorrectionResolve({ itemId }: { itemId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);

  async function resolve() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/correction-items/${itemId}/resolve`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ note }),
      });
      const data = (await response.json()) as { error?: { message: string }; allResolved?: boolean };
      if (!response.ok) {
        setError(data.error?.message ?? "The item could not be resolved.");
        return;
      }
      setDone(data.allResolved ? "Item accepted; the notice is fully resolved." : "Item accepted as resolved.");
      setOpen(false);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="mt-1.5 inline-flex items-center gap-1 text-2xs text-success">
        <CheckCircle2 className="h-3 w-3" aria-hidden /> {done}
      </p>
    );
  }

  return (
    <div className="mt-2">
      {open ? (
        <div className="space-y-1.5 rounded border border-line bg-surface-2/50 p-2">
          <label htmlFor={`resolve-${itemId}`} className="text-2xs font-medium text-ink">
            What did you verify?
          </label>
          <Textarea
            id={`resolve-${itemId}`}
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Checked revised sheet A1.0; setback now measures 6 ft against §14.20.3."
          />
          {error ? <p role="alert" className="text-2xs text-danger">{error}</p> : null}
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={() => void resolve()} loading={busy} disabled={note.trim().length < 5}>
              Accept response
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          Resolve item
        </Button>
      )}
    </div>
  );
}
