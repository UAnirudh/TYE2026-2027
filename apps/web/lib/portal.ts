import "server-only";
import { notFound } from "next/navigation";
import type { SessionContext } from "./auth";
import { ensurePermitAccess, loadPermitOrThrow } from "./permits";

/**
 * Portal access is narrower than staff access: an applicant may only open a
 * permit they own. Staff sessions use the staff workspace instead.
 */
export function loadPortalPermit(session: SessionContext, permitId: string) {
  try {
    const permit = loadPermitOrThrow(permitId);
    ensurePermitAccess(session, permit);
    if (session.role === "applicant" && permit.applicant_user_id !== session.user.id) notFound();
    return permit;
  } catch {
    notFound();
  }
}
