import { z } from "zod";
import { answerAssistantQuestion, type AssistantAction } from "@civiclayer/document-intelligence";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";

export const runtime = "nodejs";

const ACTIONS: AssistantAction[] = [
  "summarize_application",
  "identify_missing_documents",
  "find_applicable_regulations",
  "compare_revisions",
  "explain_finding",
  "draft_correction",
  "summarize_activity",
  "find_similar_cases",
  "freeform",
];

const schema = z.object({
  question: z.string().min(2).max(2000),
  action: z.string().optional(),
  permitId: z.string().optional(),
  findingId: z.string().optional(),
  route: z.string().optional(),
});

export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  const session = await apiSession();
  await rateLimitRequest("assistant", 30, 60_000);
  const body = await readJson(request, schema);
  const municipalityId = session.municipalityId;
  if (!municipalityId) {
    throw new ApiError(400, "no_municipality", "The assistant needs a municipality context.");
  }
  if (body.permitId) {
    const permit = loadPermitOrThrow(body.permitId);
    ensurePermitAccess(session, permit);
  }
  const action = body.action && ACTIONS.includes(body.action as AssistantAction) ? (body.action as AssistantAction) : "freeform";

  const answer = await answerAssistantQuestion({
    question: body.question,
    municipalityId,
    permitId: body.permitId ?? null,
    action,
    findingId: body.findingId ?? null,
  });

  return json({
    answer: answer.answer,
    citations: answer.citations,
    confidence: answer.confidence,
    limitations: answer.limitations,
    suggestedActions: answer.suggestedActions,
    securityNotice: answer.securityNotice,
    contextUsed: answer.contextUsed,
    provider: answer.provider,
    model: answer.model,
  });
});
