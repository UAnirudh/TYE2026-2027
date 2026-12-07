"use client";

import * as React from "react";
import { CheckCircle2, Info } from "lucide-react";
import { Button, Checkbox, Field, Input, Select, Textarea } from "@civiclayer/ui";

type Kind = "demo" | "contact";

const INTERESTS = [
  "Building permits",
  "Plan review and corrections",
  "Inspections",
  "Regulation management",
  "Workflow automation",
  "Something else",
];

/**
 * Marketing form. It deliberately has no backend: this build must not create
 * leads, send email, or imply a working CRM. Validation is local and the success
 * state says exactly what happened.
 */
export function LeadForm({ kind = "demo" }: { kind?: Kind }) {
  const [status, setStatus] = React.useState<"idle" | "invalid" | "preview">("idle");
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nextErrors: Record<string, string> = {};
    if (!String(form.get("name") ?? "").trim()) nextErrors.name = "Enter your name.";
    if (!String(form.get("email") ?? "").includes("@")) nextErrors.email = "Enter a work email address.";
    if (!String(form.get("municipality") ?? "").trim()) nextErrors.municipality = "Enter the municipality or organisation.";
    if (kind === "demo" && !String(form.get("interest") ?? "")) nextErrors.interest = "Choose an area of interest.";
    setErrors(nextErrors);
    setStatus(Object.keys(nextErrors).length > 0 ? "invalid" : "preview");
  }

  return (
    <div>
      <div className="flex items-start gap-2 rounded-md border border-info/20 bg-info-soft px-3 py-2.5 text-xs text-info">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <p>
          <strong className="font-semibold">Preview form.</strong> This demonstration build does not send, store, or route
          requests. Submitting validates the fields locally and stops there. Nothing is emailed or added to a CRM.
        </p>
      </div>

      <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor={`${kind}-name`} required error={errors.name}>
            <Input id={`${kind}-name`} name="name" autoComplete="name" placeholder="Alex Morgan" />
          </Field>
          <Field label="Work email" htmlFor={`${kind}-email`} required error={errors.email}>
            <Input id={`${kind}-email`} name="email" type="email" autoComplete="email" placeholder="alex@city.example" />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Municipality or organisation" htmlFor={`${kind}-municipality`} required error={errors.municipality}>
            <Input id={`${kind}-municipality`} name="municipality" autoComplete="organization" placeholder="City of …" />
          </Field>
          <Field label="Your role" htmlFor={`${kind}-role`} hint="Optional">
            <Input id={`${kind}-role`} name="role" autoComplete="organization-title" placeholder="Permit manager" />
          </Field>
        </div>

        {kind === "demo" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Area of interest" htmlFor="demo-interest" required error={errors.interest}>
              <Select id="demo-interest" name="interest" defaultValue="">
                <option value="" disabled>Select one</option>
                {INTERESTS.map((interest) => (
                  <option key={interest} value={interest}>{interest}</option>
                ))}
              </Select>
            </Field>
            <Field label="Annual permit volume" htmlFor="demo-volume" hint="Optional">
              <Select id="demo-volume" name="volume" defaultValue="">
                <option value="">Prefer not to say</option>
                <option value="under-250">Under 250</option>
                <option value="250-1000">250–1,000</option>
                <option value="1000-5000">1,000–5,000</option>
                <option value="over-5000">Over 5,000</option>
              </Select>
            </Field>
          </div>
        ) : null}

        <Field
          label={kind === "demo" ? "What would you like to see?" : "How can we help?"}
          htmlFor={`${kind}-notes`}
          hint="Optional"
        >
          <Textarea
            id={`${kind}-notes`}
            name="notes"
            rows={4}
            placeholder={
              kind === "demo"
                ? "Review queues, evidence-linked findings, correction cycles, integrations…"
                : "Questions about the demonstration, security model, or research…"
            }
          />
        </Field>

        <Checkbox
          name="consent"
          label="I understand this is a demonstration environment and not a production service."
          description="Do not enter real personal information or confidential government documents."
        />

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" size="lg">
            {kind === "demo" ? "Request a demo" : "Send message"}
          </Button>
          <p className="text-2xs text-ink-subtle">No mailing list. No third-party analytics on this form.</p>
        </div>

        {status === "invalid" ? (
          <p role="alert" className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
            Check the highlighted fields. Nothing was sent.
          </p>
        ) : null}

        {status === "preview" ? (
          <div className="rounded-md border border-success/20 bg-success-soft px-3 py-3 text-xs text-success">
            <p className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4" aria-hidden /> Fields validated — preview only.
            </p>
            <p className="mt-1 leading-relaxed text-ink-muted">
              No request was sent and no data was stored. In a live deployment, this form would create a lead with an audit
              record and notify the team. Until then, use the demonstration environment directly with the seeded accounts.
            </p>
            <a href="/login" className="mt-2 inline-block font-medium text-brand hover:underline">
              Open the demonstration workspace →
            </a>
          </div>
        ) : null}
      </form>
    </div>
  );
}
