import { ApiError, apiHandler, json, requireApiPermission } from "@/lib/api";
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
  // Assessment records are internal review data. The applicant portal shows
  // only confirmed findings, so an applicant must not read pending candidate
  // findings through this route, even for their own application.
  if (session.role === "applicant") {
    throw new ApiError(403, "forbidden", "Assessment records are internal review data.");
  }
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit);
  return json(loadAssessmentReport(permit.id, permit.municipality_id));
});
