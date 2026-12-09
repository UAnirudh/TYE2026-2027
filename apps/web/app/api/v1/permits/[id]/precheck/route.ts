import { one } from "@civiclayer/database";
import { runPermitReview } from "@civiclayer/document-intelligence";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { drainJobs } from "@/lib/jobs";
import { coverageLabel, reviewCoverage } from "@/lib/review-coverage";
import { evaluateApplicantReadiness } from "@/lib/readiness";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Resolve the draft an applicant may pre-check. Every applicant route reuses
 * this so a new response shape cannot skip the tenant or ownership check.
 */
async function loadApplicantPrecheckPermit(params: Record<string, string>) {
  const session = await apiSession();
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit, true);
  if (permit.status !== "DRAFT" && permit.status !== "INCOMPLETE") {
    throw new ApiError(409, "precheck_not_applicable", "Pre-check is available on draft or incomplete applications.");
  }
  if (session.role === "applicant" && permit.applicant_user_id !== session.user.id) {
    throw new ApiError(404, "permit_not_found", "That application does not exist.");
  }
  return { permit, session };
}

/**
 * Readiness-only read. It computes the deterministic checklist view without
 * draining jobs, running the regulatory review, storing a report, or writing
 * an audit event. The Documents step uses it before the required-document gate
 * so the applicant sees the reason for each gap without waiting for a review.
 */
export const GET = apiHandler(async (_request, { params }) => {
  await rateLimitRequest("precheck-readiness", 30, 60_000);
  const { permit } = await loadApplicantPrecheckPermit(params);
  return json({ readiness: evaluateApplicantReadiness(permit) });
});

/**
 * Applicant pre-check. Produces the same evidence-gated findings as the staff
 * pipeline, but the applicant sees only advisory information. Findings never
 * block submission; staff make every decision.
 */
export const POST = apiHandler(async (_request, { params }) => {
  await assertSameOrigin();
  await rateLimitRequest("precheck", 6, 60_000);
  const { permit, session } = await loadApplicantPrecheckPermit(params);

  // Give queued uploads a chance to finish so the pre-check is meaningful.
  await drainJobs(3);

  // Build readiness after draining, so a document that finished in this request
  // is not reported as still unprocessed. A missing document is unaffected.
  const readiness = evaluateApplicantReadiness(permit);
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
      readiness,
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
    readiness,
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
