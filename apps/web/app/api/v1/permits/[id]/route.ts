import { apiHandler, json } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { all, one } from "@civiclayer/database";

export const runtime = "nodejs";

export const GET = apiHandler(async (request, { params }) => {
  const session = await apiSession();
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit);
  const property = one<{
    address_line1: string;
    address_line2: string | null;
    city: string;
    state: string;
    postal_code: string;
    parcel_id: string | null;
    zoning: string | null;
    lot_area_sqft: number | null;
  }>("SELECT address_line1, address_line2, city, state, postal_code, parcel_id, zoning, lot_area_sqft FROM properties WHERE id = ?", [
    permit.property_id,
  ]);
  const findings = all<{ id: string; title: string; severity: string; outcome: string; reviewer_disposition: string }>(
    "SELECT id, title, severity, outcome, reviewer_disposition FROM findings WHERE permit_id = ? AND superseded_at IS NULL ORDER BY created_at",
    [permit.id],
  );
  return json({ permit, property, findings });
});
