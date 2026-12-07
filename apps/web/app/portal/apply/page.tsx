import type { Metadata } from "next";
import { all, one } from "@civiclayer/database";
import { requireApplicant } from "@/lib/auth";
import { ApplyWizard } from "@/components/portal/apply-wizard";

export const metadata: Metadata = { title: "Start an application" };
export const dynamic = "force-dynamic";

export default async function ApplyPage() {
  const session = await requireApplicant();
  const municipalityId = session.municipalityId ?? "";
  const types = all<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    category: string;
    fee_cents: number;
    sla_days: number;
    form_schema_json: string;
    required_documents_json: string;
  }>(
    `SELECT id, code, name, description, category, fee_cents, sla_days, form_schema_json, required_documents_json
     FROM permit_types WHERE municipality_id = ? AND enabled = 1 ORDER BY category, name`,
    [municipalityId],
  );
  const profile = one<{ phone: string | null; company: string | null }>(
    "SELECT phone, company FROM applicant_profiles WHERE user_id = ?",
    [session.user.id],
  );

  return (
    <div className="mx-auto max-w-4xl">
      <ApplyWizard
        municipalityName={session.municipalityName ?? "the municipality"}
        municipalityState={session.municipalityState ?? "WA"}
        permitTypes={types.map((type) => ({
          id: type.id,
          code: type.code,
          name: type.name,
          description: type.description,
          category: type.category,
          feeCents: type.fee_cents,
          slaDays: type.sla_days,
          form: JSON.parse(type.form_schema_json) as {
            key: string;
            label: string;
            type: string;
            required: boolean;
            options?: string[];
            unit?: string;
            help?: string;
          }[],
          requiredDocuments: JSON.parse(type.required_documents_json) as string[],
        }))}
        applicant={{
          name: session.user.name,
          email: session.user.email,
          phone: profile?.phone ?? "",
          company: profile?.company ?? "",
        }}
      />
    </div>
  );
}
