"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { Button, Field, Select, Textarea } from "@civiclayer/ui";

export function MessageComposer({ permitId, applicantView = false }: { permitId: string; applicantView?: boolean }) {
  const router = useRouter();
  const [body, setBody] = React.useState("");
  const [visibility, setVisibility] = React.useState("applicant");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body, visibility }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The message could not be sent.");
        return;
      }
      setBody("");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 border-t border-line pt-3">
      <Field label="Add a message" htmlFor="permit-message">
        <Textarea
          id="permit-message"
          rows={3}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Write to the applicant or leave an internal note…"
        />
      </Field>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="w-48">
          {!applicantView ? (
            <Field label="Visibility" htmlFor="message-visibility">
              <Select id="message-visibility" value={visibility} onChange={(event) => setVisibility(event.target.value)}>
                <option value="applicant">Applicant can see</option>
                <option value="internal">Internal note only</option>
              </Select>
            </Field>
          ) : null}
        </div>
        <Button variant="primary" onClick={() => void send()} loading={busy} disabled={body.trim().length < 2}>
          <Send className="h-3.5 w-3.5" aria-hidden /> Send
        </Button>
      </div>
      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
