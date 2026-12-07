import type { Metadata } from "next";
import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { all } from "@civiclayer/database";
import { Card, CardContent, PageHeader, StatusBadge, buttonVariants } from "@civiclayer/ui";
import { formatDate } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";

export const metadata: Metadata = { title: "My applications" };
export const dynamic = "force-dynamic";

export default async function PortalApplicationsPage() {
  const session = await requireApplicant();
  const permits = all<{
    id: string;
    permit_number: string;
    status: string;
    address: string;
    type_name: string;
    submitted_at: string | null;
    updated_at: string;
    open_corrections: number;
  }>(
    `SELECT p.id, p.permit_number, p.status, pr.address_line1 AS address, t.name AS type_name, p.submitted_at, p.updated_at,
            (SELECT COUNT(*) FROM correction_items ci JOIN correction_notices cn ON cn.id = ci.notice_id WHERE cn.permit_id = p.id AND ci.status = 'open' AND cn.status = 'sent') AS open_corrections
     FROM permits p JOIN properties pr ON pr.id = p.property_id LEFT JOIN permit_types t ON t.id = p.permit_type_id
     WHERE p.municipality_id = ? AND p.applicant_user_id = ? AND p.deleted_at IS NULL ORDER BY p.updated_at DESC`,
    [session.municipalityId ?? "", session.user.id],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="My applications"
        description="Every application you have started with this municipality."
        actions={
          <Link href="/portal/apply" className={buttonVariants({ variant: "primary" })}>
            <FilePlus2 className="h-4 w-4" aria-hidden /> New application
          </Link>
        }
      />
      <Card>
        <CardContent className="p-0">
          {permits.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">You have not started an application yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {permits.map((permit) => (
                <li key={permit.id}>
                  <Link href={`/portal/applications/${permit.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-surface-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {permit.permit_number}
                        <StatusBadge status={permit.status} />
                        {permit.open_corrections > 0 ? (
                          <span className="rounded-full bg-warning-soft px-1.5 py-0.5 text-2xs text-warning">
                            {permit.open_corrections} correction{permit.open_corrections === 1 ? "" : "s"}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">{permit.address} · {permit.type_name}</p>
                    </div>
                    <p className="text-2xs text-ink-subtle">
                      {permit.submitted_at ? `Submitted ${formatDate(permit.submitted_at)}` : "Draft"} · updated {formatDate(permit.updated_at)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
