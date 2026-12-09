import { completenessEvaluationSchema } from "@civiclayer/contracts";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson, requireApiPermission } from "@/lib/api";
import { nowIso } from "@civiclayer/database";
import { evaluateCompletenessSnapshot } from "@/lib/completeness";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Standalone application-completeness evaluation.
 *
 * The caller supplies application metadata, a document inventory, and optional
 * extracted facts. Requirements come only from the session tenant's permit-type
 * configuration; there is no way to pass a requirement set or another tenant's
 * identifier. Nothing is persisted, so this endpoint can be used by an
 * integration before a permit exists in CivicLayer.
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

  return json({
    permitType,
    report,
    persisted: false,
    note:
      "Repeating identical input returns the same report and fingerprint. Nothing was stored and no permit record was changed.",
  });
});
