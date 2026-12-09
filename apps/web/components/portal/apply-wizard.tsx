"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Field,
  Input,
  Select,
  Textarea,
  cn,
} from "@civiclayer/ui";
import { DOCUMENT_CATEGORY_LABELS, formatCurrency as formatMoney, type DocumentCategory } from "@civiclayer/contracts";
import type { ApplicantReadiness } from "@civiclayer/rules-engine";

interface FormField {
  key: string;
  label: string;
  type: string;
  required: boolean;
  options?: string[];
  unit?: string;
  help?: string;
}

interface PermitType {
  id: string;
  code: string;
  name: string;
  description: string | null;
  category: string;
  feeCents: number;
  slaDays: number;
  form: FormField[];
  requiredDocuments: string[];
}

interface PrecheckResult {
  ready: boolean;
  message?: string;
  readiness?: ApplicantReadiness;
  summary?: { findings: number; actionable: number; rulesSkipped: number };
  findings?: {
    id: string;
    title: string;
    explanation: string;
    severity: string;
    outcome: string;
    citation: string | null;
    page: number | null;
    verification: string;
  }[];
  coverage?: { key: string; label: string; status: string; statusLabel: string; detail: string }[];
  notExamined?: string[];
  disclaimer?: string;
}

interface Props {
  municipalityName: string;
  municipalityState: string;
  permitTypes: PermitType[];
  applicant: { name: string; email: string; phone: string; company: string };
}

const STEPS = ["Location", "Project type", "Project details", "Contact", "Documents", "Pre-check", "Review"] as const;
const STORAGE_KEY = "cl-apply-draft-v1";

type ReadinessTone = "success" | "warning" | "danger" | "neutral";

const READINESS_OVERALL: Record<ApplicantReadiness["overall"], { label: string; tone: ReadinessTone }> = {
  ready_to_submit: { label: "Ready to submit", tone: "success" },
  missing_information: { label: "Missing information", tone: "warning" },
  needs_clarification: { label: "Needs clarification", tone: "warning" },
  manual_verification: { label: "Manual verification required", tone: "neutral" },
  configuration_problem: { label: "Checklist problem", tone: "danger" },
};

const READINESS_ITEM: Record<ApplicantReadiness["items"][number]["status"], { label: string; tone: ReadinessTone }> = {
  ready: { label: "Ready", tone: "success" },
  missing_information: { label: "Missing", tone: "warning" },
  needs_clarification: { label: "Clarify", tone: "warning" },
  manual_verification: { label: "Manual check", tone: "neutral" },
  unsupported: { label: "Not checked", tone: "neutral" },
  configuration_problem: { label: "Checklist problem", tone: "danger" },
};

function ReadinessPanel({
  readiness,
  refreshing,
  onRefresh,
}: {
  readiness: ApplicantReadiness;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const overall = READINESS_OVERALL[readiness.overall];
  return (
    <section aria-labelledby="readiness-title" className="overflow-hidden rounded-md border border-line">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line bg-surface-2/40 px-3 py-2.5">
        <div className="min-w-0">
          <h3 id="readiness-title" className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <ClipboardCheck className="h-4 w-4 text-brand" aria-hidden /> Submission readiness
          </h3>
          <p className="mt-0.5 text-xs text-ink-muted">{readiness.summary}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={overall.tone}>{overall.label}</Badge>
          <Button variant="ghost" size="sm" onClick={onRefresh} loading={refreshing}>
            Check again
          </Button>
        </div>
      </div>
      <ul className="divide-y divide-line">
        {readiness.items.map((item) => (
          <li key={item.key} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">{item.label}</p>
              <p className="mt-0.5 text-ink-muted">{item.detail}</p>
              {item.action ? <p className="mt-1 text-2xs font-medium text-ink">{item.action}</p> : null}
              {item.sourceLabel ? (
                <p className="mt-1 text-2xs text-ink-subtle">Configured by {item.sourceLabel}</p>
              ) : null}
            </div>
            <Badge tone={READINESS_ITEM[item.status].tone} size="sm">
              {READINESS_ITEM[item.status].label}
            </Badge>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-3 py-2 text-2xs text-ink-subtle">{readiness.disclaimer}</p>
    </section>
  );
}

type Values = Record<string, string>;

interface UploadedFile {
  category: string;
  name: string;
  documentId: string;
  versionId: string;
  queuePosition?: number | null;
}

export function ApplyWizard({ municipalityName, municipalityState, permitTypes, applicant }: Props) {
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [values, setValues] = React.useState<Values>({
    addressLine1: "",
    city: municipalityName,
    state: municipalityState,
    postalCode: "",
    parcelId: "",
    zoning: "",
    permitTypeId: "",
    description: "",
    valuation: "",
    applicantName: applicant.name,
    applicantEmail: applicant.email,
    applicantPhone: applicant.phone,
    company: applicant.company,
    declarationName: "",
  });
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [permit, setPermit] = React.useState<{ id: string; permitNumber: string } | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [uploads, setUploads] = React.useState<UploadedFile[]>([]);
  const [uploading, setUploading] = React.useState<string | null>(null);
  const [precheck, setPrecheck] = React.useState<PrecheckResult | null>(null);
  const [checking, setChecking] = React.useState(false);
  const [readiness, setReadiness] = React.useState<ApplicantReadiness | null>(null);
  const [checkingReadiness, setCheckingReadiness] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [declared, setDeclared] = React.useState(false);
  const restored = React.useRef(false);

  const type = permitTypes.find((candidate) => candidate.id === values.permitTypeId) ?? null;
  const requiredCategories = type?.requiredDocuments ?? [];

  React.useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as { values?: Values; answers?: Record<string, string>; permit?: { id: string; permitNumber: string } };
      if (parsed.values) setValues((current) => ({ ...current, ...parsed.values }));
      if (parsed.answers) setAnswers(parsed.answers);
      if (parsed.permit) setPermit(parsed.permit);
    } catch {
      /* corrupt draft — start clean */
    }
  }, []);

  React.useEffect(() => {
    if (!restored.current) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ values, answers, permit }));
  }, [values, answers, permit]);

  function set(field: string, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  function validate(current: number): string | null {
    if (current === 0) {
      if (!values.addressLine1.trim()) return "Enter the project address.";
      if (!values.city.trim()) return "Enter the city.";
      if (!values.postalCode.trim()) return "Enter the postal code.";
    }
    if (current === 1 && !type) return "Choose the type of application.";
    if (current === 2) {
      if (!values.description.trim() || values.description.trim().length < 20) {
        return "Describe the project in at least 20 characters.";
      }
      if (type) {
        for (const field of type.form) {
          if (field.required && !answers[field.key]?.trim()) return `“${field.label}” is required.`;
        }
      }
    }
    if (current === 3) {
      if (!values.applicantName.trim()) return "Enter your full name.";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.applicantEmail)) return "Enter a valid email address.";
      if (!answers.relationship) return "Tell us your relationship to the property.";
    }
    if (current === 4 && type) {
      for (const category of requiredCategories) {
        if (!uploads.some((upload) => upload.category === category)) {
          return `Upload the ${(DOCUMENT_CATEGORY_LABELS[category as DocumentCategory] ?? category).toLowerCase()} before continuing.`;
        }
      }
    }
    if (current === 6) {
      if (!declared) return "Acknowledge the declaration to submit.";
      if (values.declarationName.trim().length < 3) return "Type your full name as your signature.";
    }
    return null;
  }

  async function next() {
    const problem = validate(step);
    if (problem) {
      setError(problem);
      return;
    }
    if (step === 3 && !permit) {
      const created = await createDraft();
      if (!created) return;
    }
    setError(null);
    setStep((current) => Math.min(STEPS.length - 1, current + 1));
    if (step + 1 === 5) void runPrecheck();
  }

  async function createDraft(): Promise<boolean> {
    if (!type) return false;
    setCreating(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/permits", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          permitTypeId: type.id,
          property: {
            addressLine1: values.addressLine1.trim(),
            city: values.city.trim(),
            state: values.state || municipalityState,
            postalCode: values.postalCode.trim(),
            parcelId: values.parcelId.trim() || undefined,
            zoning: values.zoning.trim() || undefined,
          },
          applicant: {
            name: values.applicantName.trim(),
            email: values.applicantEmail.trim(),
            phone: values.applicantPhone.trim() || undefined,
            relationship: answers.relationship || "owner",
          },
          description: values.description.trim(),
          valuationCents: Math.round(Number(values.valuation || "0") * 100),
          answers: Object.entries(answers)
            .filter(([, value]) => value.trim().length > 0)
            .map(([fieldKey, value]) => {
              const field = type.form.find((candidate) => candidate.key === fieldKey);
              const parsed = field?.type === "number" ? Number(value) : value;
              return { fieldKey, value: parsed };
            }),
        }),
      });
      const data = (await response.json()) as { permitId?: string; permitNumber?: string; error?: { message: string } };
      if (!response.ok || !data.permitId) {
        setError(data.error?.message ?? "The draft could not be created.");
        return false;
      }
      setPermit({ id: data.permitId, permitNumber: data.permitNumber ?? "Draft" });
      router.refresh();
      return true;
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      return false;
    } finally {
      setCreating(false);
    }
  }

  const refreshReadiness = React.useCallback(async (permitId: string) => {
    setCheckingReadiness(true);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/precheck`);
      const data = (await response.json()) as { readiness?: ApplicantReadiness };
      if (!response.ok || !data.readiness) return;
      setReadiness(data.readiness);
      setPrecheck((current) => (current ? { ...current, readiness: data.readiness } : current));
    } catch {
      // The panel is advisory; the full pre-check reports connection errors.
    } finally {
      setCheckingReadiness(false);
    }
  }, []);

  React.useEffect(() => {
    if (step !== 4 || !permit) return;
    void refreshReadiness(permit.id);
  }, [step, permit, refreshReadiness]);

  async function upload(category: string, file: File) {
    if (!permit) {
      setError("Create the draft before uploading documents.");
      return;
    }
    setUploading(category);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("category", category);
      body.set("name", DOCUMENT_CATEGORY_LABELS[category as DocumentCategory] ?? file.name);
      const existing = uploads.find((uploaded) => uploaded.category === category);
      if (existing) {
        body.set("documentId", existing.documentId);
        body.set("changeNote", "Replaced during application drafting");
      }
      const response = await fetch(`/api/v1/permits/${permit.id}/documents`, { method: "POST", body });
      const data = (await response.json()) as {
        documentId?: string;
        versionId?: string;
        queuePosition?: number | null;
        error?: { message: string };
      };
      if (!response.ok || !data.documentId || !data.versionId) {
        setError(data.error?.message ?? "The file could not be uploaded.");
        return;
      }
      setUploads((current) => [
        ...current.filter((uploaded) => uploaded.category !== category),
        { category, name: file.name, documentId: data.documentId!, versionId: data.versionId!, queuePosition: data.queuePosition },
      ]);
      setPrecheck(null);
      void refreshReadiness(permit.id);
    } catch {
      setError("The upload failed. Try a smaller PDF or image.");
    } finally {
      setUploading(null);
    }
  }

  async function runPrecheck() {
    if (!permit) return;
    setChecking(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/permits/${permit.id}/precheck`, { method: "POST" });
      const data = (await response.json()) as PrecheckResult & { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The pre-check could not run.");
        return;
      }
      setPrecheck(data);
    } catch {
      setError("Could not reach the server for the pre-check.");
    } finally {
      setChecking(false);
    }
  }

  async function submit() {
    if (!permit) return;
    const problem = validate(6);
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/permits/${permit.id}/transition`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          trigger: "applicant.submit",
          declaration: {
            text: `I, ${values.declarationName.trim()}, declare that the information and documents I am submitting are true and complete to the best of my knowledge. I understand that submitting this application does not grant approval or permission to begin work.`,
            signatureName: values.declarationName.trim(),
          },
        }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The application could not be submitted.");
        return;
      }
      window.localStorage.removeItem(STORAGE_KEY);
      router.push(`/portal/applications/${permit.id}?submitted=1`);
    } catch {
      setError("Could not reach the server. Your draft is saved; try submitting again.");
    } finally {
      setSubmitting(false);
    }
  }

  const progress = Math.round(((step + 1) / STEPS.length) * 100);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-2xs font-semibold uppercase tracking-[0.12em] text-brand">Apply to {municipalityName}</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">Start a permit application</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Answer a few questions, upload your plans, and run a free pre-check before you submit. Your draft saves in this
          browser.
        </p>
      </div>

      <ol className="flex flex-wrap gap-x-3 gap-y-1 text-2xs" aria-label="Application progress">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === step ? "step" : undefined}
            className={cn(
              "flex items-center gap-1",
              index === step ? "font-semibold text-brand" : index < step ? "text-success" : "text-ink-subtle",
            )}
          >
            <span
              className={cn(
                "flex h-4 w-4 items-center justify-center rounded-full border text-[10px]",
                index < step ? "border-success bg-success text-white" : index === step ? "border-brand bg-brand text-white" : "border-line-strong",
              )}
            >
              {index < step ? <Check className="h-2.5 w-2.5" aria-hidden /> : index + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>
      <div className="h-1 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Percent complete">
        <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-card border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      ) : null}

      <Card>
        <CardContent className="p-4 sm:p-5">
          {step === 0 ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold">Where is the work?</h2>
                <p className="text-xs text-ink-muted">Use the address shown on your property records. You can add a parcel number if you know it.</p>
              </div>
              <Field label="Street address" htmlFor="addressLine1" required>
                <Input id="addressLine1" value={values.addressLine1} onChange={(event) => set("addressLine1", event.target.value)} autoComplete="street-address" placeholder="1420 Cedar Avenue" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="City" htmlFor="city" required>
                  <Input id="city" value={values.city} onChange={(event) => set("city", event.target.value)} autoComplete="address-level2" />
                </Field>
                <Field label="State" htmlFor="state">
                  <Input id="state" value={values.state} onChange={(event) => set("state", event.target.value)} maxLength={2} autoComplete="address-level1" />
                </Field>
                <Field label="Postal code" htmlFor="postalCode" required>
                  <Input id="postalCode" value={values.postalCode} onChange={(event) => set("postalCode", event.target.value)} inputMode="numeric" autoComplete="postal-code" />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Parcel number" htmlFor="parcelId" hint="Optional. Helps staff match your property record.">
                  <Input id="parcelId" value={values.parcelId} onChange={(event) => set("parcelId", event.target.value)} placeholder="042-118-0033" />
                </Field>
                <Field label="Zoning district" htmlFor="zoning" hint="Optional. Staff will verify the zoning.">
                  <Input id="zoning" value={values.zoning} onChange={(event) => set("zoning", event.target.value)} placeholder="R-1" />
                </Field>
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-3">
              <div>
                <h2 className="text-base font-semibold">What are you applying for?</h2>
                <p className="text-xs text-ink-muted">Fees and review targets are set by {municipalityName}. The fee is not charged in this demonstration.</p>
              </div>
              <div className="grid gap-2">
                {permitTypes.map((candidate) => (
                  <label
                    key={candidate.id}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-md border px-3 py-3 transition-colors",
                      values.permitTypeId === candidate.id ? "border-brand bg-brand-soft/50" : "border-line hover:bg-surface-2",
                    )}
                  >
                    <input
                      type="radio"
                      name="permitType"
                      value={candidate.id}
                      checked={values.permitTypeId === candidate.id}
                      onChange={() => {
                        set("permitTypeId", candidate.id);
                        setAnswers({});
                        setUploads([]);
                        setPrecheck(null);
                        setReadiness(null);
                      }}
                      className="mt-0.5 h-4 w-4 text-brand"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-ink">{candidate.name}</span>
                        <Badge tone="neutral" size="sm">{candidate.category}</Badge>
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-muted">{candidate.description}</span>
                      <span className="mt-1 flex flex-wrap gap-x-3 text-2xs text-ink-subtle">
                        <span>Fee {formatMoney(candidate.feeCents)}</span>
                        <span>Target {candidate.slaDays} business days</span>
                        <span>{candidate.requiredDocuments.length} required documents</span>
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          {step === 2 && type ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold">Tell us about the project</h2>
                <p className="text-xs text-ink-muted">These answers are checked against the documents you upload.</p>
              </div>
              <Field label="Project description" htmlFor="description" required hint="What is being built, changed, or added?">
                <Textarea id="description" rows={4} value={values.description} onChange={(event) => set("description", event.target.value)} />
              </Field>
              <Field label="Estimated construction value (USD)" htmlFor="valuation" hint="Used for fee calculation and review routing.">
                <Input id="valuation" inputMode="decimal" value={values.valuation} onChange={(event) => set("valuation", event.target.value)} placeholder="250000" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                {type.form.map((field) => (
                  <div key={field.key} className={field.type === "text" || field.type === "select" ? "sm:col-span-1" : ""}>
                    <Field label={field.label + (field.unit ? ` (${field.unit})` : "")} htmlFor={`answer-${field.key}`} required={field.required} hint={field.help}>
                      {field.type === "select" ? (
                        <Select
                          id={`answer-${field.key}`}
                          value={answers[field.key] ?? ""}
                          onChange={(event) => setAnswers((current) => ({ ...current, [field.key]: event.target.value }))}
                        >
                          <option value="">Select…</option>
                          {(field.options ?? []).map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </Select>
                      ) : (
                        <Input
                          id={`answer-${field.key}`}
                          type={field.type === "number" ? "number" : "text"}
                          inputMode={field.type === "number" ? "decimal" : undefined}
                          value={answers[field.key] ?? ""}
                          onChange={(event) => setAnswers((current) => ({ ...current, [field.key]: event.target.value }))}
                        />
                      )}
                    </Field>
                  </div>
                ))}
              </div>
              <p className="rounded border border-info/20 bg-info-soft px-2.5 py-2 text-2xs text-info">
                Values you enter here are compared with extracted document text. If they disagree, the pre-check will ask you to
                reconcile them rather than guessing.
              </p>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold">Who should we contact?</h2>
                <p className="text-xs text-ink-muted">We use this for correction notices and inspection scheduling.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Full name" htmlFor="applicantName" required>
                  <Input id="applicantName" value={values.applicantName} onChange={(event) => set("applicantName", event.target.value)} autoComplete="name" />
                </Field>
                <Field label="Email" htmlFor="applicantEmail" required>
                  <Input id="applicantEmail" type="email" value={values.applicantEmail} onChange={(event) => set("applicantEmail", event.target.value)} autoComplete="email" />
                </Field>
                <Field label="Phone" htmlFor="applicantPhone">
                  <Input id="applicantPhone" type="tel" value={values.applicantPhone} onChange={(event) => set("applicantPhone", event.target.value)} autoComplete="tel" />
                </Field>
                <Field label="Company or firm" htmlFor="company">
                  <Input id="company" value={values.company} onChange={(event) => set("company", event.target.value)} autoComplete="organization" />
                </Field>
              </div>
              <Field label="Your relationship to the property" htmlFor="relationship" required>
                <Select id="relationship" value={answers.relationship ?? ""} onChange={(event) => setAnswers((current) => ({ ...current, relationship: event.target.value }))}>
                  <option value="">Select…</option>
                  <option value="owner">Property owner</option>
                  <option value="contractor">Contractor</option>
                  <option value="agent">Authorized agent</option>
                  <option value="architect">Architect</option>
                  <option value="tenant">Tenant</option>
                </Select>
              </Field>
              {values.applicantEmail !== applicant.email ? (
                <p className="rounded border border-warning/20 bg-warning-soft px-2.5 py-2 text-2xs text-warning">
                  You are applying with a different contact email than your account. Updates still go to your signed-in account.
                </p>
              ) : null}
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">Upload your documents</h2>
                  <p className="text-xs text-ink-muted">PDF, PNG, or JPEG. Up to 20 MB each. Files are processed locally in this environment.</p>
                </div>
                {permit ? <Badge tone="neutral">{permit.permitNumber}</Badge> : null}
              </div>
              <ul className="space-y-2">
                {requiredCategories.map((category) => {
                  const uploaded = uploads.find((candidate) => candidate.category === category);
                  return (
                    <li key={category} className="rounded-md border border-line p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-ink">{DOCUMENT_CATEGORY_LABELS[category as DocumentCategory] ?? category}</p>
                          <p className="text-2xs text-ink-subtle">
                            {uploaded ? `${uploaded.name} · processing` : "Required"}
                          </p>
                        </div>
                        {uploaded ? (
                          <Badge tone="success"><CheckCircle2 className="h-3 w-3" aria-hidden /> Uploaded</Badge>
                        ) : (
                          <span className="text-2xs text-warning">Required</span>
                        )}
                      </div>
                      <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded border border-dashed border-line-strong px-3 py-2 text-xs text-ink-muted hover:border-brand/50 hover:bg-brand-soft/30">
                        {uploading === category ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <UploadCloud className="h-4 w-4" aria-hidden />}
                        {uploaded ? "Replace file" : "Choose file"}
                        <input
                          type="file"
                          accept="application/pdf,image/png,image/jpeg"
                          className="sr-only"
                          disabled={uploading !== null}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) void upload(category, file);
                            event.target.value = "";
                          }}
                          aria-label={`Upload ${DOCUMENT_CATEGORY_LABELS[category as DocumentCategory] ?? category}`}
                        />
                      </label>
                    </li>
                  );
                })}
              </ul>
              {checkingReadiness && !readiness ? (
                <p className="flex items-center gap-2 rounded border border-line p-3 text-xs text-ink-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Checking the configured checklist…
                </p>
              ) : null}
              {readiness ? (
                <ReadinessPanel
                  readiness={readiness}
                  refreshing={checkingReadiness}
                  onRefresh={() => {
                    if (permit) void refreshReadiness(permit.id);
                  }}
                />
              ) : null}
              <p className="text-2xs text-ink-subtle">
                Upload only what is required. You can add more documents after submission from your application page.
              </p>
            </div>
          ) : null}

          {step === 5 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-1.5 text-base font-semibold"><Sparkles className="h-4 w-4 text-brand" aria-hidden /> Check your application</h2>
                  <p className="text-xs text-ink-muted">
                    The readiness check lists missing or conflicting information from the municipality&apos;s configured checklist.
                    The regulatory pre-check then reads your uploaded plans. Both are advisory: staff make every decision.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => void runPrecheck()} loading={checking}>
                  {precheck ? "Run again" : "Run pre-check"}
                </Button>
              </div>

              {checking ? (
                <div className="space-y-1.5 rounded border border-line p-3 text-xs text-ink-muted">
                  <p className="flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Checking the checklist and documents…</p>
                  <p className="text-2xs text-ink-subtle">This can take a few seconds for multi-page plan sets.</p>
                </div>
              ) : null}

              {(() => {
                const current = precheck?.readiness ?? readiness;
                return !checking && current ? (
                  <ReadinessPanel
                    readiness={current}
                    refreshing={checkingReadiness}
                    onRefresh={() => {
                      if (permit) void refreshReadiness(permit.id);
                    }}
                  />
                ) : null;
              })()}

              {!checking && precheck && !precheck.ready ? (
                <p className="rounded border border-warning/20 bg-warning-soft p-3 text-xs text-warning">{precheck.message}</p>
              ) : null}

              {!checking && precheck?.ready ? (
                <>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div className="rounded border border-line p-2.5">
                      <p className="text-2xs text-ink-subtle">Findings</p>
                      <p className="metric text-lg font-semibold">{precheck.summary?.findings ?? 0}</p>
                    </div>
                    <div className="rounded border border-line p-2.5">
                      <p className="text-2xs text-ink-subtle">Possibly needs attention</p>
                      <p className="metric text-lg font-semibold text-warning">{precheck.summary?.actionable ?? 0}</p>
                    </div>
                    <div className="rounded border border-line p-2.5">
                      <p className="text-2xs text-ink-subtle">Checks not run</p>
                      <p className="metric text-lg font-semibold">{precheck.summary?.rulesSkipped ?? 0}</p>
                    </div>
                  </div>
                  <ul className="space-y-1.5">
                    {(precheck.findings ?? []).map((finding) => (
                      <li key={finding.id} className="rounded border border-line p-2.5">
                        <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink">
                          <Badge tone={finding.severity === "critical" || finding.severity === "high" ? "danger" : "warning"} size="sm">
                            {finding.severity}
                          </Badge>
                          {finding.title}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">{finding.explanation}</p>
                        <p className="mt-1 text-2xs text-ink-subtle">
                          {finding.citation ?? "No verified citation — staff will review"}
                          {finding.page ? ` · page ${finding.page}` : ""}
                          {finding.verification === "unverified" ? " · evidence unverified" : ""}
                        </p>
                      </li>
                    ))}
                    {(precheck.findings ?? []).length === 0 ? (
                      <li className="rounded border border-line p-3 text-xs text-ink-muted">
                        No findings were detected in the categories that ran. That does not mean the application is compliant;
                        review the coverage below.
                      </li>
                    ) : null}
                  </ul>
                  {precheck.coverage ? (
                    <div className="rounded border border-line p-3">
                      <p className="text-2xs font-semibold uppercase tracking-wide text-ink-subtle">What was checked</p>
                      <ul className="mt-1.5 grid gap-1 sm:grid-cols-2">
                        {precheck.coverage.map((row) => (
                          <li key={row.key} className="flex items-center justify-between gap-2 text-2xs">
                            <span className="text-ink-muted">{row.label}</span>
                            <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-ink">{row.statusLabel}</span>
                          </li>
                        ))}
                      </ul>
                      {precheck.notExamined?.length ? (
                        <p className="mt-2 text-2xs text-warning">
                          Not examined: {precheck.notExamined.join("; ")}.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  <p className="text-2xs text-ink-subtle">{precheck.disclaimer}</p>
                </>
              ) : null}

              {!checking && !precheck ? (
                <p className="rounded border border-line p-3 text-xs text-ink-muted">
                  Run the pre-check to see missing documents, conflicting dimensions, and citations to the applicable code
                  sections before you submit.
                </p>
              ) : null}
            </div>
          ) : null}

          {step === 6 ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold">Review and submit</h2>
                <p className="text-xs text-ink-muted">Check the details below. You can still go back and edit before submitting.</p>
              </div>
              <dl className="grid gap-3 rounded border border-line p-3 text-xs sm:grid-cols-2">
                <div><dt className="text-2xs text-ink-subtle">Project address</dt><dd className="mt-0.5 font-medium text-ink">{values.addressLine1}, {values.city} {values.state} {values.postalCode}</dd></div>
                <div><dt className="text-2xs text-ink-subtle">Application type</dt><dd className="mt-0.5 font-medium text-ink">{type?.name}</dd></div>
                <div><dt className="text-2xs text-ink-subtle">Applicant</dt><dd className="mt-0.5 font-medium text-ink">{values.applicantName} · {values.applicantEmail}</dd></div>
                <div><dt className="text-2xs text-ink-subtle">Fee</dt><dd className="mt-0.5 font-medium text-ink">{type ? formatMoney(type.feeCents) : "—"} (not charged)</dd></div>
                <div className="sm:col-span-2"><dt className="text-2xs text-ink-subtle">Description</dt><dd className="mt-0.5 whitespace-pre-wrap text-ink">{values.description}</dd></div>
                <div className="sm:col-span-2">
                  <dt className="text-2xs text-ink-subtle">Documents</dt>
                  <dd className="mt-0.5 text-ink">
                    {requiredCategories.map((category) => `${DOCUMENT_CATEGORY_LABELS[category as DocumentCategory] ?? category}: ${uploads.some((upload) => upload.category === category) ? "uploaded" : "missing"}`).join(" · ")}
                  </dd>
                </div>
              </dl>

              <div className="rounded border border-line bg-surface-2/50 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ink"><ShieldCheck className="h-3.5 w-3.5 text-brand" aria-hidden /> Declaration</p>
                <p className="mt-1 text-2xs leading-relaxed text-ink-muted">
                  I declare that the information and documents I am submitting are true and complete to the best of my
                  knowledge. I understand that the municipality may request additional information, schedule inspections, and
                  that submitting this application does not grant approval or permission to begin work.
                </p>
                <label className="mt-2 flex items-start gap-2 text-xs text-ink">
                  <input type="checkbox" checked={declared} onChange={(event) => setDeclared(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-line-strong text-brand" />
                  I have read and agree to this declaration.
                </label>
                <div className="mt-2 max-w-sm">
                  <Field label="Type your full name as a signature" htmlFor="signature" required>
                    <Input id="signature" value={values.declarationName} onChange={(event) => set("declarationName", event.target.value)} autoComplete="name" />
                  </Field>
                </div>
              </div>
              <p className="flex items-start gap-1.5 text-2xs text-ink-subtle">
                <FileText className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                Your submission is recorded in an append-only audit trail with your account, timestamp, and file checksums.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-2 pb-6">
        <Button
          variant="secondary"
          onClick={() => {
            setError(null);
            setStep((current) => Math.max(0, current - 1));
          }}
          disabled={step === 0 || submitting || creating}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back
        </Button>
        <div className="flex items-center gap-2">
          {step === 4 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStep(5);
                void runPrecheck();
              }}
              disabled={uploading !== null}
            >
              Skip for now
            </Button>
          ) : null}
          {step < STEPS.length - 1 ? (
            <Button variant="primary" onClick={() => void next()} loading={creating}>
              {step === 3 ? "Save and continue" : "Continue"}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Button>
          ) : (
            <Button variant="primary" onClick={() => void submit()} loading={submitting} disabled={!permit}>
              <Send className="h-3.5 w-3.5" aria-hidden /> Submit application
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
