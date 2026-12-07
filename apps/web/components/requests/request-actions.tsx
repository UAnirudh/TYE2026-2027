"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button, Field, Select, Textarea } from "@civiclayer/ui";
import { SERVICE_REQUEST_TRANSITIONS, type ServiceRequestStatus } from "@/lib/service-request-catalog";

interface Option {
  id: string;
  name: string;
}

export function RequestActions({
  requestId,
  status,
  priority,
  departmentId,
  assignedTo,
  departments,
  staff,
}: {
  requestId: string;
  status: string;
  priority: string;
  departmentId: string | null;
  assignedTo: string | null;
  departments: Option[];
  staff: Option[];
}) {
  const router = useRouter();
  const [nextStatus, setNextStatus] = React.useState(status);
  const [nextPriority, setNextPriority] = React.useState(priority);
  const [nextDepartment, setNextDepartment] = React.useState(departmentId ?? "");
  const [nextAssignee, setNextAssignee] = React.useState(assignedTo ?? "");
  const [resolutionNote, setResolutionNote] = React.useState("");
  const [note, setNote] = React.useState("");
  const [visibility, setVisibility] = React.useState<"internal" | "public">("internal");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<string | null>(null);

  const allowed = SERVICE_REQUEST_TRANSITIONS[status as ServiceRequestStatus] ?? [];
  const requiresResolution = nextStatus === "resolved" || nextStatus === "rejected";
  const nothingChanged =
    nextStatus === status && nextPriority === priority && nextDepartment === (departmentId ?? "") && nextAssignee === (assignedTo ?? "") && !note.trim() && !resolutionNote.trim();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (requiresResolution && !resolutionNote.trim()) {
      setError("Add a resolution note before resolving or rejecting the request.");
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(null);
    try {
      const response = await fetch(`/api/v1/service-requests/${requestId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          priority: nextPriority,
          departmentId: nextDepartment || null,
          assignedTo: nextAssignee || null,
          resolutionNote: resolutionNote.trim() || null,
          note: note.trim() || null,
          noteVisibility: visibility,
        }),
      });
      const data = (await response.json()) as { changed?: string[]; error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The request could not be updated.");
        return;
      }
      setSaved("Request updated. The change is recorded in the audit trail.");
      setNote("");
      setResolutionNote("");
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const terminal = allowed.length === 0;

  return (
    <form onSubmit={submit} className="space-y-3">
      {terminal ? (
        <p className="rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-ink-muted">
          This request is in a terminal state. Status changes are disabled; the record stays available for audit.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Status" htmlFor="action-status" hint="Only valid next steps are listed.">
          <Select
            id="action-status"
            value={nextStatus}
            onChange={(event) => setNextStatus(event.target.value)}
            disabled={terminal}
            className="h-9 text-sm"
          >
            <option value={status}>{status.replace(/_/g, " ")} (current)</option>
            {allowed.map((option) => (
              <option key={option} value={option}>
                {option.replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="action-priority">
          <Select id="action-priority" value={nextPriority} onChange={(event) => setNextPriority(event.target.value)} className="h-9 text-sm">
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </Select>
        </Field>
        <Field label="Department" htmlFor="action-department">
          <Select
            id="action-department"
            value={nextDepartment}
            onChange={(event) => setNextDepartment(event.target.value)}
            className="h-9 text-sm"
          >
            <option value="">Unrouted</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Assigned staff" htmlFor="action-assignee">
          <Select
            id="action-assignee"
            value={nextAssignee}
            onChange={(event) => setNextAssignee(event.target.value)}
            className="h-9 text-sm"
          >
            <option value="">Unassigned</option>
            {staff.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field
        label="Resolution note"
        htmlFor="action-resolution"
        hint={requiresResolution ? "Required to resolve or reject." : "Optional; shown publicly when the request closes."}
      >
        <Textarea
          id="action-resolution"
          rows={2}
          value={resolutionNote}
          onChange={(event) => setResolutionNote(event.target.value)}
          placeholder="What was done, or why the request is being rejected."
          className="text-sm"
        />
      </Field>

      <div className="rounded-md border border-line bg-surface-2/50 p-3">
        <Field label="Add an update" htmlFor="action-note" hint="Internal notes are never shown to residents.">
          <Textarea
            id="action-note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Crew scheduled, duplicate confirmed, more information needed…"
            className="text-sm"
          />
        </Field>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5">
            <input
              type="radio"
              name="visibility"
              checked={visibility === "internal"}
              onChange={() => setVisibility("internal")}
              className="h-3.5 w-3.5 accent-brand"
            />
            Internal note
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="radio"
              name="visibility"
              checked={visibility === "public"}
              onChange={() => setVisibility("public")}
              className="h-3.5 w-3.5 accent-brand"
            />
            Public update (visible with the reference)
          </label>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="rounded-md border border-success/20 bg-success-soft px-3 py-2 text-xs font-medium text-success">
          {saved}
        </p>
      ) : null}

      <Button type="submit" variant="primary" disabled={saving || nothingChanged} className="w-full sm:w-auto">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {saving ? "Saving…" : "Save update"}
      </Button>
      <p className="text-2xs text-ink-subtle">
        Every status change is recorded in the audit trail. Terminal requests cannot be reopened from this screen.
      </p>
    </form>
  );
}
