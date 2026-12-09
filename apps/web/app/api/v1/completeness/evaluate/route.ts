import { completenessEvaluationSchema } from "@civiclayer/contracts";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson, requireApiPermission } from "@/lib/api";
import { appendAuditEvent, nowIso } from "@civiclayer/database";
import { evaluateCompletenessSnapshot } from "@/lib/completeness";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Standalone application-completeness evaluation.
 *
 * The caller supplies application metadata, a document inventory, and optional
 * extracted facts. Requirements come only from the session tenant's permit-type
 * configuration; there is no way to pass a requirement set or another tenant's
 * identifier. No report or permit is stored, so this endpoint can be used by an
 * integration before a permit exists in CivicLayer. One audit event records the
 * evaluation with counts only.
 *
 * The output is advisory. It never approves, denies, or submits an application.
 */
export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  const session = await requireApiPermission("permit.read.all");
  if (!session.municipalityId) {
    throw new ApiError(403, "no_municipality", "This account is not attached to a municipality.");
  }
  await rateLimitRequest("completeness:evaluate", 20, 60_000);
  const input = await readJson(request, completenessEvaluationSchema);

  const { report, permitType } = evaluateCompletenessSnapshot({
    municipalityId: session.municipalityId,
    permitTypeCode: input.permitTypeCode,
    asOf: input.asOf ?? nowIso(),
    answers: input.answers ?? {},
    documents: (input.documents ?? []).map((document) => ({
      category: document.category,
      processingStatus: document.processingStatus,
      version: document.version,
      superseded: document.superseded ?? false,
    })),
    facts: (input.facts ?? []).map((fact) => ({
      key: fact.key,
      value: fact.value,
      unit: fact.unit ?? null,
      documentId: fact.documentId,
      page: fact.page ?? null,
    })),
  });

  // Usage is recorded as an audit event with counts only. No document content,
  // answer values, or external identifiers are stored. There is no billing
  // meter or per-client quota beyond the IP rate limit.
  appendAuditEvent({
    municipalityId: session.municipalityId,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "completeness.evaluated",
    entityType: "completeness",
    entityId: report.inputsFingerprint,
    metadata: {
      permitType: permitType.code,
      outcome: report.outcome,
      missingFields: report.missingFields.length,
      missingDocuments: report.missingDocuments.length,
      persisted: false,
    },
  });

  return json({
    permitType,
    report,
    persisted: false,
    usageRecorded: true,
    note:
      "No report or permit was stored. One audit event records the evaluation with counts only. The same payload and `asOf` return the same report and fingerprint.",
  });
});
