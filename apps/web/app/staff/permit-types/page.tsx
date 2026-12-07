import type { Metadata } from "next";
import Link from "next/link";
import { Layers } from "lucide-react";
import { all, count, parseJson } from "@civiclayer/database";
import { formatCurrency, formatNumber } from "@civiclayer/contracts";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader, TableWrap } from "@civiclayer/ui";
import { requirePermission } from "@/lib/auth";
import { DemoNotice, TableEmptyRow, documentLabel } from "@/components/admin/shared";

export const metadata: Metadata = { title: "Permit types" };
export const dynamic = "force-dynamic";

interface PermitTypeRow {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string | null;
  requires_plans: number;
  requires_zoning_review: number;
  sla_days: number;
  fee_cents: number;
  enabled: number;
  required_documents_json: string;
  open_permits: number;
  total_permits: number;
}

export default async function PermitTypesPage() {
  const session = await requirePermission("settings.manage");
  const municipalityId = session.municipalityId ?? "";

  const permitTypes = all<PermitTypeRow>(
    `SELECT t.id, t.code, t.name, t.category, t.description, t.requires_plans, t.requires_zoning_review,
            t.sla_days, t.fee_cents, t.enabled, t.required_documents_json,
            (SELECT COUNT(*) FROM permits p WHERE p.permit_type_id = t.id
               AND p.status NOT IN ('COMPLETED','WITHDRAWN','EXPIRED','DENIED','DRAFT')) AS open_permits,
            (SELECT COUNT(*) FROM permits p WHERE p.permit_type_id = t.id) AS total_permits
     FROM permit_types t WHERE t.municipality_id = ? ORDER BY t.code ASC`,
    [municipalityId],
  );

  const forms = count(
    "SELECT COUNT(*) AS c FROM permit_types WHERE municipality_id = ? AND json_array_length(form_schema_json) > 0",
    [municipalityId],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Permit types"
        description="The application types this municipality accepts, with the checklist and service-level target applied at intake."
        actions={
          <>
            <Badge tone="neutral">{permitTypes.length} configured</Badge>
            <Badge tone="brand">{forms} with published forms</Badge>
          </>
        }
      />

      <DemoNotice />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Configured types</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Fees are illustrative demonstration values, not a fee schedule adopted by any jurisdiction.
            </p>
          </div>
          <Layers className="h-4 w-4 text-ink-subtle" aria-hidden />
        </CardHeader>
        <TableWrap>
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">
              Permit types with category, review target, illustrative fee, review requirements, required documents, and
              active permit counts
            </caption>
            <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
              <tr>
                <th scope="col" className="h-9 px-3 font-medium">Type</th>
                <th scope="col" className="h-9 px-3 font-medium">Category</th>
                <th scope="col" className="h-9 px-3 font-medium">Target</th>
                <th scope="col" className="h-9 px-3 font-medium">Fee</th>
                <th scope="col" className="h-9 px-3 font-medium">Reviews</th>
                <th scope="col" className="h-9 px-3 font-medium">Required documents</th>
                <th scope="col" className="h-9 px-3 text-right font-medium">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {permitTypes.length === 0 ? (
                <TableEmptyRow colSpan={7} message="No permit types are configured." />
              ) : (
                permitTypes.map((type) => {
                  const requiredDocuments = parseJson<string[]>(type.required_documents_json, []);
                  return (
                    <tr key={type.id} className="align-top hover:bg-surface-2/50">
                      <td className="px-3 py-3">
                        <p className="font-medium text-ink">
                          {type.name} <span className="font-mono text-2xs text-ink-subtle">{type.code}</span>
                        </p>
                        <p className="mt-0.5 max-w-sm text-2xs leading-relaxed text-ink-muted">
                          {type.description ?? "No description recorded."}
                        </p>
                        {!type.enabled ? (
                          <Badge tone="warning" size="sm" className="mt-1">
                            Disabled for new applications
                          </Badge>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-muted">{type.category}</td>
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums text-ink-muted">{type.sla_days} days</td>
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums text-ink-muted">
                        {formatCurrency(type.fee_cents)}
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-muted">
                        <ul className="space-y-1">
                          <li>{type.requires_plans ? "Plan review" : "No plan review"}</li>
                          <li>{type.requires_zoning_review ? "Zoning review" : "Zoning review not required"}</li>
                        </ul>
                      </td>
                      <td className="px-3 py-3">
                        <ul className="flex max-w-xs flex-wrap gap-1">
                          {requiredDocuments.length === 0 ? (
                            <li className="text-2xs text-ink-subtle">None</li>
                          ) : (
                            requiredDocuments.map((document) => (
                              <li key={document}>
                                <Badge tone="outline" size="sm">
                                  {documentLabel(document)}
                                </Badge>
                              </li>
                            ))
                          )}
                        </ul>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Link
                          href={`/staff/permits?type=${type.id}`}
                          className="tabular-nums font-medium text-brand hover:underline"
                        >
                          {formatNumber(type.open_permits)}
                        </Link>
                        <p className="text-2xs text-ink-subtle">{formatNumber(type.total_permits)} total</p>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </TableWrap>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-2xs text-ink-subtle">
          <span>
            Intake enforces the required-document list before a permit can be accepted. Adding a document later does not
            remove a confirmed finding.
          </span>
          <Link href="/staff/forms" className="text-brand hover:underline">
            View application forms
          </Link>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Why a checklist matters</CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-ink-muted">
            Completeness checks are deterministic: a required category either has a processed current version or it does
            not. This is the first gate before a reviewer sees the file.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Service targets</CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-ink-muted">
            Targets roll up to <code className="font-mono text-[11px]">target_review_at</code> at submission. Overdue work
            is computed from that stored date, not from a client-side estimate.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Configuration changes</CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-ink-muted">
            This screen is read-only. Editing types, fees, or checklists requires an audited configuration endpoint; none
            is exposed in the demonstration build.
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
