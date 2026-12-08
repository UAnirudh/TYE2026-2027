"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Field, Input, Select, Textarea } from "@civiclayer/ui";
import { formatCurrency } from "@civiclayer/contracts";

interface PermitType {
  id: string;
  code: string;
  name: string;
  category: string;
  feeCents: number;
  slaDays: number;
}

export function IntakeForm({ permitTypes, municipalityState }: { permitTypes: PermitType[]; municipalityState: string }) {
  const router = useRouter();
  const [values, setValues] = React.useState({
    permitTypeId: permitTypes[0]?.id ?? "",
    addressLine1: "",
    city: "",
    state: municipalityState,
    postalCode: "",
    parcelId: "",
    zoning: "",
    applicantName: "",
    applicantEmail: "",
    applicantPhone: "",
    relationship: "owner",
    description: "",
    valuation: "",
  });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const type = permitTypes.find((candidate) => candidate.id === values.permitTypeId);

  function set(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/permits", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          permitTypeId: values.permitTypeId,
          property: {
            addressLine1: values.addressLine1.trim(),
            city: values.city.trim(),
            state: values.state,
            postalCode: values.postalCode.trim(),
            parcelId: values.parcelId.trim() || undefined,
            zoning: values.zoning.trim() || undefined,
          },
          applicant: {
            name: values.applicantName.trim(),
            email: values.applicantEmail.trim(),
            phone: values.applicantPhone.trim() || undefined,
            relationship: values.relationship,
          },
          description: values.description.trim(),
          valuationCents: Math.round(Number(values.valuation || "0") * 100),
          answers: [],
        }),
      });
      const data = (await response.json()) as { permitId?: string; error?: { message: string } };
      if (!response.ok || !data.permitId) {
        setError(data.error?.message ?? "The application could not be created.");
        return;
      }
      router.push(`/staff/permits/${data.permitId}?intake=1`);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Application type and property</CardTitle></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="Permit type" htmlFor="intake-type" required>
            <Select id="intake-type" value={values.permitTypeId} onChange={(event) => set("permitTypeId", event.target.value)}>
              {permitTypes.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>{candidate.name} — {formatCurrency(candidate.feeCents)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Zoning district" htmlFor="intake-zoning">
            <Input id="intake-zoning" value={values.zoning} onChange={(event) => set("zoning", event.target.value)} placeholder="R-1" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Street address" htmlFor="intake-address" required>
              <Input id="intake-address" value={values.addressLine1} onChange={(event) => set("addressLine1", event.target.value)} />
            </Field>
          </div>
          <Field label="City" htmlFor="intake-city" required>
            <Input id="intake-city" value={values.city} onChange={(event) => set("city", event.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="State" htmlFor="intake-state">
              <Input id="intake-state" value={values.state} onChange={(event) => set("state", event.target.value)} maxLength={2} />
            </Field>
            <Field label="Postal code" htmlFor="intake-postal" required>
              <Input id="intake-postal" value={values.postalCode} onChange={(event) => set("postalCode", event.target.value)} />
            </Field>
          </div>
          <Field label="Parcel number" htmlFor="intake-parcel">
            <Input id="intake-parcel" value={values.parcelId} onChange={(event) => set("parcelId", event.target.value)} />
          </Field>
          <Field label="Est. construction value (USD)" htmlFor="intake-valuation">
            <Input id="intake-valuation" inputMode="decimal" value={values.valuation} onChange={(event) => set("valuation", event.target.value)} placeholder="250000" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Project description" htmlFor="intake-description" required>
              <Textarea id="intake-description" rows={3} value={values.description} onChange={(event) => set("description", event.target.value)} />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Applicant of record</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Staff intake creates a draft on behalf of this applicant. The applicant can sign in later to respond if the email matches an account.
            </p>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" htmlFor="intake-name" required>
            <Input id="intake-name" value={values.applicantName} onChange={(event) => set("applicantName", event.target.value)} />
          </Field>
          <Field label="Email" htmlFor="intake-email" required>
            <Input id="intake-email" type="email" value={values.applicantEmail} onChange={(event) => set("applicantEmail", event.target.value)} />
          </Field>
          <Field label="Phone" htmlFor="intake-phone">
            <Input id="intake-phone" value={values.applicantPhone} onChange={(event) => set("applicantPhone", event.target.value)} />
          </Field>
          <Field label="Relationship" htmlFor="intake-relationship">
            <Select id="intake-relationship" value={values.relationship} onChange={(event) => set("relationship", event.target.value)}>
              <option value="owner">Property owner</option>
              <option value="contractor">Contractor</option>
              <option value="agent">Authorized agent</option>
              <option value="architect">Architect</option>
              <option value="tenant">Tenant</option>
            </Select>
          </Field>
          {type ? (
            <p className="sm:col-span-2 rounded border border-info/20 bg-info-soft px-2.5 py-2 text-2xs text-info">
              {type.name}: {formatCurrency(type.feeCents)} fee, {type.slaDays}-business-day review target. Fee collection is not implemented; staff must record payment through the municipality&apos;s existing process.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {error ? <p role="alert" className="rounded border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => router.back()} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="primary" loading={busy}>
          Create draft application <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </form>
  );
}
