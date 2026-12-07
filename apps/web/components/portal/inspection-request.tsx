"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@civiclayer/ui";

export function InspectionRequest({ permitId }: { permitId: string }) {
  const router = useRouter();
  const [type, setType] = React.useState("foundation");
  const [date, setDate] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/inspection-requests`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ inspectionType: type, preferredDate: date || null, notes: notes.trim() || null }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The inspection could not be requested.");
        return;
      }
      setNotes("");
      setMessage("Inspection requested. Staff will confirm the date and time.");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-card border border-line bg-surface p-3">
      <p className="text-xs font-semibold text-ink">Request an inspection</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Inspection type" htmlFor="inspection-type" required>
          <Select id="inspection-type" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="foundation">Foundation</option>
            <option value="framing">Framing</option>
            <option value="final">Final</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        <Field label="Preferred date" htmlFor="inspection-date" hint="Staff will confirm availability.">
          <Input id="inspection-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} min={new Date().toISOString().slice(0, 10)} />
        </Field>
      </div>
      <Field label="Access notes" htmlFor="inspection-notes" hint="Gate codes, site contact, animals — never include sensitive personal information.">
        <Textarea id="inspection-notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
      {message ? <p role="status" className="text-xs text-success">{message}</p> : null}
      <Button type="submit" size="sm" variant="secondary" loading={busy}>
        <CalendarPlus className="h-3.5 w-3.5" aria-hidden /> Request inspection
      </Button>
    </form>
  );
}
