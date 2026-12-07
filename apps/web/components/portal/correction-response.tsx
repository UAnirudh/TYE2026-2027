"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Paperclip, Send } from "lucide-react";
import { Button, Field, Textarea } from "@civiclayer/ui";

export function CorrectionResponse({
  permitId,
  noticeId,
  items,
}: {
  permitId: string;
  noticeId: string;
  items: { id: string; requirement: string; status: string }[];
}) {
  const router = useRouter();
  const [message, setMessage] = React.useState("");
  const [files, setFiles] = React.useState<File[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [stage, setStage] = React.useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (message.trim().length < 10) {
      setError("Describe what you changed in at least 10 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const versionIds: string[] = [];
      for (const file of files) {
        setStage(`Uploading ${file.name}…`);
        const body = new FormData();
        body.set("file", file);
        body.set("category", "supporting_documentation");
        body.set("name", file.name);
        const upload = await fetch(`/api/v1/permits/${permitId}/documents`, { method: "POST", body });
        const uploadData = (await upload.json()) as { versionId?: string; error?: { message: string } };
        if (!upload.ok || !uploadData.versionId) {
          setError(uploadData.error?.message ?? `Could not upload ${file.name}.`);
          return;
        }
        versionIds.push(uploadData.versionId);
      }
      setStage("Sending your response…");
      const response = await fetch(`/api/v1/corrections/${noticeId}/respond`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: message.trim(), documentVersionIds: versionIds }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "Your response could not be sent.");
        return;
      }
      setMessage("");
      setFiles([]);
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
      setStage(null);
    }
  }

  const open = items.filter((item) => item.status !== "resolved");

  return (
    <form onSubmit={submit} className="space-y-3 rounded-card border border-brand/25 bg-brand-soft/20 p-3">
      <div>
        <p className="text-sm font-semibold text-ink">Respond to this request</p>
        <p className="mt-0.5 text-xs text-ink-muted">
          Describe the change and attach revised documents. Staff review your response; nothing is resolved automatically.
        </p>
      </div>
      {open.length > 0 ? (
        <ul className="list-disc space-y-1 pl-4 text-xs text-ink-muted">
          {open.map((item) => (
            <li key={item.id}>{item.requirement}</li>
          ))}
        </ul>
      ) : null}
      <Field label="What did you change?" htmlFor={`response-${noticeId}`} required>
        <Textarea
          id={`response-${noticeId}`}
          rows={4}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Example: Revised sheet A-102 to show a 5 ft side setback and attached the updated plan set."
        />
      </Field>
      <label className="flex cursor-pointer items-center gap-2 rounded border border-dashed border-line-strong px-3 py-2 text-xs text-ink-muted hover:border-brand/50">
        <Paperclip className="h-4 w-4" aria-hidden />
        {files.length > 0 ? `${files.length} file(s) selected` : "Attach revised documents (optional)"}
        <input
          type="file"
          multiple
          accept="application/pdf,image/png,image/jpeg"
          className="sr-only"
          onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
          aria-label="Attach revised documents"
        />
      </label>
      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
      {stage ? <p role="status" className="text-xs text-ink-muted">{stage}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" loading={busy}>
          <Send className="h-3.5 w-3.5" aria-hidden /> Send response
        </Button>
        <span className="text-2xs text-ink-subtle">Responses are visible to staff and recorded in the audit trail.</span>
      </div>
    </form>
  );
}
