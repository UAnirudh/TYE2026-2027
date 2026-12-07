import { one } from "@civiclayer/database";
import { runPermitReview } from "@civiclayer/document-intelligence";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { drainJobs } from "@/lib/jobs";
import { coverageLabel, reviewCoverage } from "@/lib/review-coverage";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Applicant pre-check. Produces the same evidence-gated findings as the staff
 * pipeline, but the applicant sees only advisory information. Findings never
 * block submission; staff make every decision.
 */
export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await apiSession();
  await rateLimitRequest("precheck", 6, 60_000);
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit, true);
  if (permit.status !== "DRAFT" && permit.status !== "INCOMPLETE") {
    throw new ApiError(409, "precheck_not_applicable", "Pre-check is available on draft or incomplete applications.");
  }
  if (session.role === "applicant" && permit.applicant_user_id !== session.user.id) {
    throw new ApiError(404, "permit_not_found", "That application does not exist.");
  }

  // Give queued uploads a chance to finish so the pre-check is meaningful.
  await drainJobs(3);
  const processed = one<{ c: number }>(
    `SELECT COUNT(*) AS c FROM documents d JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL AND v.processing_status = 'ready'`,
    [permit.id],
  );
  if (!processed || processed.c === 0) {
    return json({
      ready: false,
      message:
        "No document has finished processing yet. Upload a plan set and wait a few seconds, then run the pre-check again.",
      findings: [],
    });
  }

  const review = await runPermitReview(permit.id, {
    actorId: session.user.id,
    trigger: "applicant_precheck",
    runnerRole: session.role,
  });
  const coverage = reviewCoverage(permit.id);

  return json({
    ready: true,
    summary: {
      findings: review.findings.length,
      actionable: review.findings.filter(
        (finding) => finding.outcome === "potential_noncompliance" || finding.outcome === "missing_information",
      ).length,
      rulesSkipped: review.checksSkipped.length,
    },
    findings: review.findings.map((finding) => ({
      id: finding.id,
      title: finding.title,
      explanation: finding.explanation,
      severity: finding.severity,
      outcome: finding.outcome,
      citation: finding.codeRef ? `${finding.codeRef} ${finding.sectionNo ?? ""}`.trim() : null,
      page: finding.evidencePage,
      documentId: finding.evidenceDocumentId,
      verification: finding.verificationStatus,
    })),
    coverage: coverage.rows.map((row) => ({ ...row, statusLabel: coverageLabel(row.status) })),
    notExamined: coverage.notExamined,
    disclaimer:
      "This pre-check is advisory. It does not approve, deny, or guarantee approval, and it cannot examine structural, fire, electrical, or energy performance.",
  });
});
