"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Loader2, Search } from "lucide-react";
import { Badge, Button, Field, Input } from "@civiclayer/ui";
import { formatDateTime } from "@civiclayer/contracts";

interface TrackingResult {
  reference: string;
  categoryLabel: string;
  status: string;
  statusLabel: string;
  addressLine1: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  resolutionNote: string | null;
  events: { body: string; createdAt: string; kind: string }[];
}

const TONES: Record<string, "neutral" | "info" | "warning" | "success" | "danger" | "brand"> = {
  submitted: "info",
  triaged: "brand",
  assigned: "brand",
  in_progress: "warning",
  resolved: "success",
  closed: "success",
  rejected: "danger",
};

export function TrackingForm({ initialReference = "" }: { initialReference?: string }) {
  const [reference, setReference] = React.useState(initialReference);
  const [contact, setContact] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<TrackingResult | null>(null);

  async function lookup(event: React.FormEvent) {
    event.preventDefault();
    if (!reference.trim()) {
      setError("Enter the reference from your confirmation.");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const params = new URLSearchParams({ reference: reference.trim(), contact: contact.trim() });
      const response = await fetch(`/api/v1/service-requests?${params.toString()}`);
      const data = (await response.json()) as { found?: boolean; request?: TrackingResult; message?: string };
      if (!response.ok || !data.found || !data.request) {
        setError(data.message ?? "No request matched that reference and contact detail.");
        return;
      }
      setResult(data.request);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section id="track" aria-labelledby="track-heading" className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
      <h2 id="track-heading" className="text-lg font-semibold tracking-[-0.01em]">
        Check a request
      </h2>
      <p className="mt-1 text-[15px] text-ink-muted">
        Enter your reference and the email, phone, or ZIP you used. Anonymous requests only need the reference.
      </p>
      <form onSubmit={lookup} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Reference" htmlFor="track-reference" required>
          <Input
            id="track-reference"
            value={reference}
            onChange={(event) => setReference(event.target.value.toUpperCase())}
            placeholder="SR-2026-XXXXX"
            className="min-h-11 font-mono text-[15px]"
            autoComplete="off"
          />
        </Field>
        <Field label="Email, phone, or ZIP" htmlFor="track-contact" hint="Not needed for anonymous requests.">
          <Input
            id="track-contact"
            value={contact}
            onChange={(event) => setContact(event.target.value)}
            className="min-h-11 text-[15px]"
            autoComplete="off"
          />
        </Field>
        <Button type="submit" variant="primary" className="min-h-11 px-4" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />}
          {loading ? "Checking…" : "Check status"}
        </Button>
      </form>

      {error ? (
        <p role="alert" className="mt-3 flex items-start gap-1.5 text-xs font-medium text-danger">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {error}
        </p>
      ) : null}

      {result ? (
        <div className="mt-5 rounded-lg border border-line">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/60 px-4 py-3">
            <div>
              <p className="font-mono text-sm font-semibold">{result.reference}</p>
              <p className="text-xs text-ink-subtle">{result.categoryLabel}</p>
            </div>
            <Badge tone={TONES[result.status] ?? "neutral"} dot>
              {result.statusLabel}
            </Badge>
          </div>
          <div className="px-4 py-3 text-sm">
            <p className="text-ink">{result.addressLine1}</p>
            <p className="mt-0.5 text-2xs text-ink-subtle">
              Received {formatDateTime(result.createdAt)} · Updated {formatDateTime(result.updatedAt)}
            </p>
            {result.resolutionNote ? (
              <div className="mt-3 rounded-md border border-success/20 bg-success-soft p-3 text-xs text-success">
                <p className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Resolution
                </p>
                <p className="mt-1 leading-relaxed">{result.resolutionNote}</p>
              </div>
            ) : null}
          </div>
          <ol className="space-y-3 border-t border-line px-4 py-4">
            {result.events.map((event, index) => (
              <li key={index} className="relative border-l border-line pl-3 text-xs">
                <span className="absolute -left-[3px] top-1.5 h-1.5 w-1.5 rounded-full bg-line-strong" aria-hidden />
                <p className="text-ink">{event.body}</p>
                <p className="mt-0.5 text-2xs text-ink-subtle">{formatDateTime(event.createdAt)}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
