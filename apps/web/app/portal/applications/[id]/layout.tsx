import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";
import { one, count } from "@civiclayer/database";
import { PageHeader, StatusBadge } from "@civiclayer/ui";
import { formatDate } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";
import { loadPortalPermit } from "@/lib/portal";
import { ApplicationTabs } from "@/components/portal/application-tabs";

export const dynamic = "force-dynamic";

export default async function PortalApplicationLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const session = await requireApplicant();
  const { id } = await params;
  const permit = loadPortalPermit(session, id);
  const property = one<{ address_line1: string; city: string; state: string; postal_code: string }>(
    "SELECT address_line1, city, state, postal_code FROM properties WHERE id = ?",
    [permit.property_id],
  );
  const type = one<{ name: string }>("SELECT name FROM permit_types WHERE id = ?", [permit.permit_type_id]);
  const corrections = count(
    `SELECT COUNT(*) AS c FROM correction_items ci JOIN correction_notices cn ON cn.id = ci.notice_id
     WHERE cn.permit_id = ? AND ci.status = 'open' AND cn.status = 'sent'`,
    [permit.id],
  );
  if (!property) notFound();

  return (
    <div className="space-y-4">
      <div>
        <Link href="/portal/applications" className="inline-flex items-center gap-1 text-2xs text-ink-muted hover:text-ink">
          <ArrowLeft className="h-3 w-3" aria-hidden /> All applications
        </Link>
        <PageHeader
          className="mt-1"
          title={
            <span className="flex flex-wrap items-center gap-2">
              {permit.permit_number}
              <StatusBadge status={permit.status} />
            </span>
          }
          description={
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" aria-hidden /> {property.address_line1}, {property.city} {property.state} {property.postal_code}</span>
              <span className="text-ink-subtle">·</span>
              <span>{type?.name}</span>
              {permit.submitted_at ? <><span className="text-ink-subtle">·</span><span>Submitted {formatDate(permit.submitted_at)}</span></> : null}
            </span>
          }
        />
      </div>
      <ApplicationTabs permitId={permit.id} corrections={corrections} />
      {children}
    </div>
  );
}
