import { apiHandler, json, requireApiPermission } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { loadAssessmentReport } from "@/lib/assessments";

export const runtime = "nodejs";

/**
 * Read the sealed assessment records for one application.
 *
 * GET only. The pipeline seals a record when it creates a rule-based finding;
 * this route re-verifies each one, including the citation text, document
 * version, page, and tenant links. It does not change a finding, a permit, or
 * any disposition.
 */
export const GET = apiHandler(async (_request, { params }) => {
  const session = await requireApiPermission("finding.read");
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit);
  return json(loadAssessmentReport(permit.id, permit.municipality_id));
});
