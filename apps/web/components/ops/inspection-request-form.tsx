"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@civiclayer/ui";

export interface EligiblePermit {
  id: string;
  permit_number: string;
  address: string;
  status: string;
}

const TYPES = [
  { value: "footing", label: "Footing" },
  { value: "foundation", label: "Foundation" },
  { value: "framing", label: "Framing" },
  { value: "electrical", label: "Electrical" },
  { value: "plumbing", label: "Plumbing" },
  { value: "mechanical", label: "Mechanical" },
  { value: "insulation", label: "Insulation" },
  { value: "final", label: "Final" },
  { value: "other", label: "Other" },
];

export function InspectionRequestForm({
  permits,
  inspectors = [],
  canAssign = false,
}: {
  permits: EligiblePermit[];
  inspectors?: { id: string; name: string }[];
  canAssign?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [permitId, setPermitId] = React.useState(permits[0]?.id ?? "");
  const [inspectionType, setInspectionType] = React.useState("framing");
  const [inspectorId, setInspectorId] = React.useState("");
  const [scheduledFor, setScheduledFor] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!permitId && permits[0]) setPermitId(permits[0].id);
  }, [permits, permitId]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const response = await fetch("/api/v1/inspections", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          permitId,
          inspectionType,
          scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : "",
          inspectorId: inspectorId || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const data = (await response.json()) as { error?: { message: string }; status?: string };
      if (!response.ok) {
        setError(data.error?.message ?? "The inspection could not be requested.");
        return;
      }
      setSuccess(`Inspection ${data.status === "scheduled" ? "scheduled" : "requested"}.`);
      setNotes("");
      setScheduledFor("");
      setInspectorId("");
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }

  if (permits.length === 0) {
    return (
      <p className="text-xs text-ink-subtle">
        No issued permits are eligible for an inspection yet. Issue a permit before requesting a field visit.
      </p>
    );
  }

  if (!open) {
    return (
      <Button type="button" variant="primary" size="md" onClick={() => setOpen(true)}>
        <CalendarPlus className="h-3.5 w-3.5" aria-hidden /> Request inspection
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="w-full max-w-xl space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold">Request an inspection</p>
        <button type="button" className="text-2xs text-ink-subtle hover:text-ink" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      <Field label="Permit" htmlFor="inspection-permit" required>
        <Select id="inspection-permit" value={permitId} onChange={(event) => setPermitId(event.target.value)} required>
          {permits.map((permit) => (
            <option key={permit.id} value={permit.id}>
              {permit.permit_number} — {permit.address} ({permit.status.replace(/_/g, " ").toLowerCase()})
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Inspection type" htmlFor="inspection-type" required>
          <Select id="inspection-type" value={inspectionType} onChange={(event) => setInspectionType(event.target.value)}>
            {TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Preferred date and time" htmlFor="inspection-date" hint="Optional">
          <Input
            id="inspection-date"
            type="datetime-local"
            value={scheduledFor}
            onChange={(event) => setScheduledFor(event.target.value)}
          />
        </Field>
      </div>
      {canAssign && inspectors.length > 0 ? (
        <Field label="Assign inspector" htmlFor="inspection-inspector" hint="Optional">
          <Select id="inspection-inspector" value={inspectorId} onChange={(event) => setInspectorId(event.target.value)}>
            <option value="">Unassigned — assign later</option>
            {inspectors.map((inspector) => (
              <option key={inspector.id} value={inspector.id}>
                {inspector.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <Field label="Notes for the inspector" htmlFor="inspection-notes" hint="Optional">
        <Textarea
          id="inspection-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={2000}
          placeholder="Access instructions, scope, or anything the inspector should know."
        />
      </Field>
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
      <div className="flex items-center gap-2">
        <Button type="submit" variant="primary" loading={loading} disabled={!permitId}>
          Request inspection
        </Button>
        <span className="text-2xs text-ink-subtle">The applicant is notified. No result is recorded yet.</span>
      </div>
    </form>
  );
}
