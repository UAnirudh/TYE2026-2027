import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { all } from "@civiclayer/database";
import { PageHeader } from "@civiclayer/ui";
import { requireStaff } from "@/lib/auth";
import { IntakeForm } from "@/components/permits/intake-form";

export const metadata: Metadata = { title: "New application" };
export const dynamic = "force-dynamic";

export default async function StaffNewPermitPage() {
  const session = await requireStaff();
  const permitTypes = all<{
    id: string;
    code: string;
    name: string;
    category: string;
    fee_cents: number;
    sla_days: number;
  }>(
    "SELECT id, code, name, category, fee_cents, sla_days FROM permit_types WHERE municipality_id = ? AND enabled = 1 ORDER BY category, name",
    [session.municipalityId ?? ""],
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/staff/permits" className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink">
        <ArrowLeft className="h-3 w-3" aria-hidden /> Back to permits
      </Link>
      <PageHeader
        title="New application"
        description="Create a draft on behalf of an applicant. Documents, pre-check, and submission follow the same lifecycle as the applicant portal."
      />
      <IntakeForm permitTypes={permitTypes.map((type) => ({ id: type.id, code: type.code, name: type.name, category: type.category, feeCents: type.fee_cents, slaDays: type.sla_days }))} municipalityState={session.municipalityState ?? "WA"} />
    </div>
  );
}
