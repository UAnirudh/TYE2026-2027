"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Construction,
  Hammer,
  Lightbulb,
  Loader2,
  MapPin,
  ShieldAlert,
  Sprout,
  Trash2,
  Trees,
  Waypoints,
} from "lucide-react";
import { Badge, Button, Field, Input, Textarea, cn } from "@civiclayer/ui";
import {
  AI_DISCLOSURE,
  EMERGENCY_NOTICE,
  REQUEST_CATEGORIES,
  categoryLabel,
} from "@/lib/service-request-catalog";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  pothole: Construction,
  streetlight: Lightbulb,
  sidewalk: Waypoints,
  graffiti: Hammer,
  illegal_dumping: Trash2,
  park_maintenance: Sprout,
  tree_hazard: Trees,
  other: MapPin,
};

interface FormState {
  category: string;
  description: string;
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  reporterName: string;
  reporterEmail: string;
  reporterPhone: string;
  anonymous: boolean;
  acknowledged: boolean;
}

const INITIAL: FormState = {
  category: "",
  description: "",
  addressLine1: "",
  city: "Cedarbrook",
  state: "WA",
  postalCode: "",
  reporterName: "",
  reporterEmail: "",
  reporterPhone: "",
  anonymous: false,
  acknowledged: false,
};

const STEPS = ["Issue", "Location", "Contact", "Review"] as const;

interface Success {
  reference: string;
  category: string;
  routing: { departmentName: string | null };
  aiSuggestion: { confidence: string; summary: string; matched: string[] };
  possibleDuplicate: { reference: string; status: string } | null;
}

export function ResidentRequestWizard() {
  const [step, setStep] = React.useState(0);
  const [form, setForm] = React.useState<FormState>(INITIAL);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<Success | null>(null);
  const [copied, setCopied] = React.useState(false);
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    try {
      const saved = sessionStorage.getItem("cl:311:draft");
      if (saved) setForm((current) => ({ ...current, ...(JSON.parse(saved) as Partial<FormState>), acknowledged: false }));
    } catch {
      /* ignore */
    }
  }, []);

  React.useEffect(() => {
    try {
      sessionStorage.setItem("cl:311:draft", JSON.stringify(form));
    } catch {
      /* ignore */
    }
  }, [form]);

  React.useEffect(() => {
    headingRef.current?.focus();
  }, [step, success]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key as string]) return current;
      const next = { ...current };
      delete next[key as string];
      return next;
    });
  }

  function validateStep(index: number): boolean {
    const next: Record<string, string> = {};
    if (index === 0) {
      if (!form.category) next.category = "Choose the option that best matches the issue.";
      if (form.description.trim().length < 10) next.description = "Describe the issue in at least 10 characters.";
    }
    if (index === 1) {
      if (form.addressLine1.trim().length < 3) next.addressLine1 = "Enter the street address or nearest landmark.";
      if (form.city.trim().length < 2) next.city = "Enter a city.";
      if (form.state.trim().length !== 2) next.state = "Use the two-letter state code.";
      if (form.postalCode && !/^\d{5}(-\d{4})?$/.test(form.postalCode.trim())) next.postalCode = "Use a 5-digit ZIP code.";
    }
    if (index === 2) {
      if (!form.anonymous && !form.reporterEmail.trim()) {
        next.reporterEmail = "Enter an email address so you can track the request, or choose to stay anonymous.";
      } else if (form.reporterEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.reporterEmail.trim())) {
        next.reporterEmail = "Enter a valid email address.";
      }
      if (form.reporterName.trim().length > 160) next.reporterName = "Keep the name under 160 characters.";
    }
    if (index === 3 && !form.acknowledged) {
      next.acknowledged = "Confirm that you understand this is a demonstration service.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function next() {
    if (!validateStep(step)) return;
    setStep((current) => Math.min(STEPS.length - 1, current + 1));
  }

  async function submit() {
    if (!validateStep(3)) return;
    setSubmitting(true);
    setServerError(null);
    try {
      const response = await fetch("/api/v1/service-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          category: form.category,
          description: form.description,
          addressLine1: form.addressLine1,
          city: form.city,
          state: form.state,
          postalCode: form.postalCode || undefined,
          reporterName: form.anonymous ? undefined : form.reporterName || undefined,
          reporterEmail: form.anonymous ? undefined : form.reporterEmail || undefined,
          reporterPhone: form.anonymous ? undefined : form.reporterPhone || undefined,
          anonymous: form.anonymous,
        }),
      });
      const data = (await response.json()) as {
        reference?: string;
        category?: string;
        routing?: { departmentName: string | null };
        aiSuggestion?: { confidence: string; summary: string; matched: string[] };
        possibleDuplicate?: { reference: string; status: string } | null;
        error?: { message: string; details?: { fieldErrors?: Record<string, string[]> } };
      };
      if (!response.ok) {
        setServerError(data.error?.message ?? "The request could not be submitted.");
        const fieldErrors = data.error?.details?.fieldErrors;
        if (fieldErrors) {
          setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([key, value]) => [key, value[0] ?? "Check this field."])));
        }
        return;
      }
      if (!data.reference) {
        setServerError("The server did not return a reference. Please try again.");
        return;
      }
      setSuccess({
        reference: data.reference,
        category: data.category ?? form.category,
        routing: data.routing ?? { departmentName: null },
        aiSuggestion: data.aiSuggestion ?? { confidence: "unknown", summary: "", matched: [] },
        possibleDuplicate: data.possibleDuplicate ?? null,
      });
      try {
        sessionStorage.removeItem("cl:311:draft");
      } catch {
        /* ignore */
      }
    } catch {
      setServerError("Could not reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyReference() {
    if (!success) return;
    try {
      await navigator.clipboard.writeText(success.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard may be blocked */
    }
  }

  if (success) {
    return (
      <section aria-labelledby="request-received" className="rounded-card border border-line bg-surface p-6 shadow-card sm:p-8">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h2 id="request-received" ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-[-0.01em] outline-none">
              Request received
            </h2>
            <p className="mt-1 text-[15px] text-ink-muted">
              Keep this reference. You will need it, plus the email or ZIP you used, to check progress.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 rounded-lg border border-line bg-surface-2/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Tracking reference</p>
            <p className="mt-1 font-mono text-xl font-semibold tracking-wide text-ink">{success.reference}</p>
          </div>
          <Button type="button" variant="secondary" onClick={copyReference} className="min-h-11">
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <ClipboardCopy className="h-4 w-4" aria-hidden />}
            {copied ? "Copied" : "Copy reference"}
          </Button>
        </div>

        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-2xs uppercase tracking-wide text-ink-subtle">Category</dt>
            <dd className="mt-0.5 font-medium">{categoryLabel(success.category)}</dd>
          </div>
          <div>
            <dt className="text-2xs uppercase tracking-wide text-ink-subtle">Suggested routing</dt>
            <dd className="mt-0.5 font-medium">{success.routing.departmentName ?? "Public Works"}</dd>
          </div>
        </dl>

        {success.possibleDuplicate ? (
          <div className="mt-4 rounded-md border border-warning/20 bg-warning-soft p-3 text-xs text-warning">
            <p className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Possible duplicate
            </p>
            <p className="mt-1 leading-relaxed">
              A similar open request ({success.possibleDuplicate.reference}) is already recorded near this location.
              Staff will check whether this is the same issue. Your request has still been saved.
            </p>
          </div>
        ) : null}

        <div className="mt-4 rounded-md border border-line bg-surface p-3">
          <div className="flex items-center gap-2">
            <Badge tone="info" size="sm">AI suggestion</Badge>
            <span className="text-2xs text-ink-subtle">Rule-based, not a decision</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{success.aiSuggestion.summary}</p>
          <p className="mt-1 text-2xs text-ink-subtle">{AI_DISCLOSURE}</p>
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <a
            href={`#track`}
            className="inline-flex min-h-11 items-center justify-center rounded-btn bg-brand px-5 text-sm font-medium text-white hover:bg-brand-hover"
          >
            Track this request
          </a>
          <button
            type="button"
            onClick={() => {
              setSuccess(null);
              setForm(INITIAL);
              setStep(0);
            }}
            className="inline-flex min-h-11 items-center justify-center rounded-btn border border-line px-5 text-sm font-medium text-ink hover:bg-surface-2"
          >
            Report another issue
          </button>
        </div>
        <p className="mt-4 text-2xs leading-relaxed text-ink-subtle">
          Demonstration environment: this request is fictional and no city crew will be dispatched. Do not submit real
          personal information.
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="report-heading" className="rounded-card border border-line bg-surface shadow-card">
      <div className="border-b border-line px-5 py-4 sm:px-6">
        <h2 id="report-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold tracking-[-0.01em] outline-none">
          Report a non-emergency issue
        </h2>
        <p className="mt-0.5 text-[15px] text-ink-muted">
          Four short steps. You can report anonymously, but then you cannot look the request up later.
        </p>
        <ol className="mt-4 flex flex-wrap gap-x-5 gap-y-2" aria-label="Progress">
          {STEPS.map((label, index) => (
            <li key={label} className="flex items-center gap-1.5 text-xs">
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full text-2xs font-semibold",
                  index < step && "bg-success text-white",
                  index === step && "bg-brand text-white",
                  index > step && "bg-surface-2 text-ink-subtle",
                )}
                aria-hidden
              >
                {index < step ? <Check className="h-3 w-3" /> : index + 1}
              </span>
              <span className={index === step ? "font-medium text-ink" : "text-ink-subtle"}>
                {label}
                {index === step ? <span className="sr-only"> (current step)</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="px-5 py-5 sm:px-6">
        {step === 0 ? (
          <div className="space-y-5">
            <fieldset aria-describedby={errors.category ? "category-error" : undefined}>
              <legend className="text-sm font-medium text-ink">What is the issue?</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {REQUEST_CATEGORIES.map((category) => {
                  const Icon = ICONS[category.key] ?? MapPin;
                  const selected = form.category === category.key;
                  return (
                    <label
                      key={category.key}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors focus-within:ring-2 focus-within:ring-brand/40",
                        selected ? "border-brand bg-brand-soft/60" : "border-line hover:border-line-strong hover:bg-surface-2/60",
                      )}
                    >
                      <input
                        type="radio"
                        name="category"
                        value={category.key}
                        checked={selected}
                        onChange={() => update("category", category.key)}
                        className="sr-only"
                      />
                      <span className={cn("mt-0.5 rounded-md p-1.5", selected ? "bg-brand text-white" : "bg-surface-2 text-ink-muted")}>
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink">{category.label}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">{category.description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {errors.category ? (
                <p id="category-error" role="alert" className="mt-2 text-xs font-medium text-danger">
                  {errors.category}
                </p>
              ) : null}
            </fieldset>

            <Field label="Describe the issue" htmlFor="description" required error={errors.description} hint="Include what you saw and anything that makes it unsafe. Do not include personal information about other people.">
              <Textarea
                id="description"
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                rows={5}
                maxLength={4000}
                className="min-h-[120px] text-[15px]"
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? "description-error" : undefined}
              />
            </Field>
            <p className="-mt-2 text-2xs text-ink-subtle">{form.description.length}/4000 characters</p>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <Field label="Street address or nearest landmark" htmlFor="address" required error={errors.addressLine1}>
              <Input
                id="address"
                value={form.addressLine1}
                onChange={(event) => update("addressLine1", event.target.value)}
                autoComplete="street-address"
                className="min-h-11 text-[15px]"
                aria-invalid={Boolean(errors.addressLine1)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="City" htmlFor="city" required error={errors.city}>
                <Input id="city" value={form.city} onChange={(event) => update("city", event.target.value)} className="min-h-11 text-[15px]" />
              </Field>
              <Field label="State" htmlFor="state" required error={errors.state}>
                <Input
                  id="state"
                  value={form.state}
                  onChange={(event) => update("state", event.target.value.toUpperCase().slice(0, 2))}
                  maxLength={2}
                  className="min-h-11 text-[15px] uppercase"
                />
              </Field>
              <Field label="ZIP code" htmlFor="postal" error={errors.postalCode} hint="Optional, but it helps verify the location.">
                <Input
                  id="postal"
                  value={form.postalCode}
                  onChange={(event) => update("postalCode", event.target.value)}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  className="min-h-11 text-[15px]"
                />
              </Field>
            </div>
            <div className="rounded-md border border-line bg-surface-2 p-3 text-xs leading-relaxed text-ink-muted">
              <p className="flex items-center gap-1.5 font-medium text-ink">
                <MapPin className="h-3.5 w-3.5" aria-hidden /> Location notes
              </p>
              <p className="mt-1">
                A map is not embedded in this demonstration. If the exact address is unclear, describe the nearest
                intersection or landmark in the description. Photo upload is not enabled in this demonstration.
              </p>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="rounded-md border border-info/20 bg-info-soft p-3 text-xs leading-relaxed text-info">
              Contact details are optional. Choose anonymous if you prefer, but then the reference is the only way to
              check the request, and staff cannot ask you follow-up questions.
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="name" error={errors.reporterName} hint="Optional">
                <Input
                  id="name"
                  value={form.reporterName}
                  onChange={(event) => update("reporterName", event.target.value)}
                  autoComplete="name"
                  disabled={form.anonymous}
                  className="min-h-11 text-[15px]"
                />
              </Field>
              <Field
                label="Email"
                htmlFor="email"
                required={!form.anonymous}
                error={errors.reporterEmail}
                hint="Used only to track this request and receive updates."
              >
                <Input
                  id="email"
                  type="email"
                  value={form.reporterEmail}
                  onChange={(event) => update("reporterEmail", event.target.value)}
                  autoComplete="email"
                  disabled={form.anonymous}
                  className="min-h-11 text-[15px]"
                  aria-invalid={Boolean(errors.reporterEmail)}
                />
              </Field>
            </div>
            <Field label="Phone" htmlFor="phone" hint="Optional. Include only if you are comfortable being contacted.">
              <Input
                id="phone"
                type="tel"
                value={form.reporterPhone}
                onChange={(event) => update("reporterPhone", event.target.value)}
                autoComplete="tel"
                disabled={form.anonymous}
                className="min-h-11 text-[15px]"
              />
            </Field>
            <label className="flex items-start gap-2.5 rounded-md border border-line p-3 text-sm">
              <input
                type="checkbox"
                checked={form.anonymous}
                onChange={(event) => update("anonymous", event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                aria-describedby="anonymous-help"
              />
              <span>
                <span className="font-medium text-ink">Report anonymously</span>
                <span id="anonymous-help" className="mt-0.5 block text-xs leading-relaxed text-ink-muted">
                  Your name, email, and phone are not stored. You will still get a reference, but status updates cannot be
                  sent to you.
                </span>
              </span>
            </label>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <dl className="space-y-2 rounded-lg border border-line bg-surface-2/50 p-4 text-sm">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-ink-subtle">Issue</dt>
                <dd className="text-right font-medium">{categoryLabel(form.category)}</dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-ink-subtle">Location</dt>
                <dd className="text-right font-medium">
                  {form.addressLine1}
                  <br />
                  {form.city}, {form.state} {form.postalCode}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-ink-subtle">Contact</dt>
                <dd className="text-right font-medium">
                  {form.anonymous ? "Anonymous" : form.reporterEmail || "—"}
                  {!form.anonymous && form.reporterName ? <span className="block text-xs font-normal text-ink-subtle">{form.reporterName}</span> : null}
                </dd>
              </div>
              <div>
                <dt className="text-ink-subtle">Description</dt>
                <dd className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed">{form.description}</dd>
              </div>
            </dl>

            <div className="rounded-md border border-warning/20 bg-warning-soft p-3 text-xs leading-relaxed text-warning">
              <p className="flex items-center gap-1.5 font-medium">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> Reminder
              </p>
              <p className="mt-1">{EMERGENCY_NOTICE}</p>
            </div>

            <label className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={form.acknowledged}
                onChange={(event) => update("acknowledged", event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                aria-invalid={Boolean(errors.acknowledged)}
                aria-describedby={errors.acknowledged ? "acknowledged-error" : undefined}
              />
              <span>
                I understand this is a fictional demonstration service, that no crew will be dispatched, and that I should
                not submit real personal information.
              </span>
            </label>
            {errors.acknowledged ? (
              <p id="acknowledged-error" role="alert" className="text-xs font-medium text-danger">
                {errors.acknowledged}
              </p>
            ) : null}
            {serverError ? (
              <p role="alert" className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
                {serverError}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
          <button
            type="button"
            onClick={() => setStep((current) => Math.max(0, current - 1))}
            disabled={step === 0 || submitting}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-btn px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </button>
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={next} className="min-h-11 px-5 text-[15px]" variant="primary">
              Continue <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          ) : (
            <Button type="button" onClick={submit} disabled={submitting} className="min-h-11 px-5 text-[15px]" variant="primary">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {submitting ? "Submitting…" : "Submit request"}
            </Button>
          )}
        </div>
        <p aria-live="polite" className="sr-only">
          {step === 0 ? "Step 1 of 4: issue" : `Step ${step + 1} of 4: ${STEPS[step]?.toLowerCase()}`}
        </p>
      </div>
    </section>
  );
}
