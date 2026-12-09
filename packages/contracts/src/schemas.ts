import { z } from "zod";
import { PERMIT_STATUSES } from "./status";
import { REVIEWER_DISPOSITIONS, SEVERITIES, ASSESSMENT_OUTCOMES } from "./findings";

export const idSchema = z.string().min(6).max(64);
export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(200, "Password is too long");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
  redirectTo: z.string().max(500).optional(),
});

/** Only same-origin absolute paths are valid post-login redirects. */
export function isSafeInternalPath(value: string | null | undefined): value is string {
  if (!value || value.length > 500) return false;
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  if (value.includes("\\") || /%5c/i.test(value)) return false;
  if (/[\u0000-\u001f]/.test(value)) return false;
  return true;
}

export const signupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  password: passwordSchema,
  municipalitySlug: z.string().trim().min(1).max(80).default("cedarbrook"),
});

export const applicationAnswerSchema = z.object({
  fieldKey: z.string().min(1).max(100),
  value: z.union([z.string().max(5000), z.number(), z.boolean(), z.null()]),
});

export const createPermitSchema = z.object({
  permitTypeId: idSchema,
  property: z.object({
    addressLine1: z.string().trim().min(3).max(200),
    addressLine2: z.string().trim().max(120).optional().or(z.literal("")),
    city: z.string().trim().min(2).max(120),
    state: z.string().trim().length(2).toUpperCase(),
    postalCode: z.string().trim().regex(/^\d{5}(-\d{4})?$/, "Use a 5-digit ZIP code"),
    parcelId: z.string().trim().max(64).optional().or(z.literal("")),
    zoning: z.string().trim().max(32).optional().or(z.literal("")),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
  }),
  applicant: z.object({
    name: z.string().trim().min(2).max(160),
    email: emailSchema,
    phone: z.string().trim().max(32).optional().or(z.literal("")),
    relationship: z.enum(["owner", "contractor", "agent", "architect", "tenant", "other"]),
  }),
  description: z.string().trim().min(20, "Describe the project in at least 20 characters").max(5000),
  valuationCents: z.number().int().min(0).max(1_000_000_000_00),
  answers: z.array(applicationAnswerSchema).max(60).default([]),
  completenessAcknowledged: z.boolean().optional(),
});

export const transitionSchema = z.object({
  trigger: z.string().min(1).max(60),
  reason: z.string().trim().max(2000).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const assignSchema = z.object({
  userId: idSchema.nullable(),
  departmentId: idSchema.nullable().optional(),
  note: z.string().max(500).optional(),
});

export const dispositionSchema = z.object({
  disposition: z.enum(REVIEWER_DISPOSITIONS),
  reasoning: z.string().trim().min(3, "Add a short rationale").max(2000),
  severity: z.enum(SEVERITIES).optional(),
  title: z.string().trim().max(200).optional(),
  explanation: z.string().trim().max(4000).optional(),
});

export const correctionNoticeSchema = z.object({
  findingIds: z.array(idSchema).min(1, "Select at least one finding"),
  summary: z.string().trim().min(10).max(4000),
  dueInDays: z.number().int().min(1).max(120).default(14),
  send: z.boolean().default(false),
});

export const correctionResponseSchema = z.object({
  message: z.string().trim().min(10, "Describe what changed").max(4000),
  documentIds: z.array(idSchema).max(30).default([]),
});

export const knowledgeSourceSchema = z.object({
  title: z.string().trim().min(3).max(200),
  url: z.string().trim().url().max(500).optional().or(z.literal("")),
  kind: z.enum(["code", "administrative_rule", "guidance", "form", "policy"]),
  codeRef: z.string().trim().max(60).optional().or(z.literal("")),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  licenseNote: z.string().max(500).optional().or(z.literal("")),
  text: z.string().trim().min(40, "Paste the authorised text to ingest").max(400_000),
});

export const assistantQuerySchema = z.object({
  question: z.string().trim().min(3).max(2000),
  permitId: idSchema.optional(),
  route: z.string().max(200).optional(),
  action: z
    .enum([
      "summarize_application",
      "identify_missing_documents",
      "find_applicable_regulations",
      "compare_revisions",
      "explain_finding",
      "draft_correction",
      "summarize_activity",
      "find_similar_cases",
      "freeform",
    ])
    .default("freeform"),
  findingId: idSchema.optional(),
});

export const workflowGraphSchema = z.object({
  nodes: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        type: z.string().min(1).max(60),
        label: z.string().min(1).max(120),
        position: z.object({ x: z.number(), y: z.number() }),
        config: z.record(z.unknown()).default({}),
      }),
    )
    .min(2)
    .max(80),
  edges: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        source: z.string().min(1).max(80),
        target: z.string().min(1).max(80),
        label: z.string().max(80).optional(),
      }),
    )
    .max(200),
});

export const workflowSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).default(""),
  graph: workflowGraphSchema,
});

export const inspectionRequestSchema = z.object({
  permitId: idSchema,
  inspectionType: z.enum(["footing", "framing", "plumbing", "electrical", "final", "fire", "other"]),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(2000).optional(),
});

export const inspectionResultSchema = z.object({
  result: z.enum(["passed", "failed", "partially_completed", "additional_information_required", "cancelled"]),
  notes: z.string().trim().min(5, "Record what you observed").max(4000),
  checklist: z.record(z.union([z.boolean(), z.string()])).optional(),
});

export const savedViewSchema = z.object({
  page: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(60),
  query: z.record(z.string().max(500)),
  isDefault: z.boolean().optional(),
});

export const demoRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  organization: z.string().trim().min(2).max(160),
  role: z.string().trim().max(120).optional().or(z.literal("")),
  municipalitySize: z.string().trim().max(60).optional().or(z.literal("")),
  message: z.string().trim().max(2000).optional().or(z.literal("")),
  source: z.string().trim().max(60).optional(),
});

export const evaluateSchema = z.object({
  datasetId: idSchema,
  agentKey: z.string().max(60).default("compliance_review"),
});

/**
 * Standalone application-completeness input.
 *
 * The caller supplies application metadata and a document inventory; approved
 * requirements come from the tenant's own permit-type configuration. The
 * endpoint does not accept a tenant identifier or a requirement set, so a
 * caller cannot import requirements from another municipality.
 */
export const completenessDocumentSchema = z.object({
  category: z.string().trim().min(1).max(60),
  processingStatus: z.enum(["queued", "processing", "ready", "failed"]),
  version: z.number().int().min(1).max(10_000),
  superseded: z.boolean().default(false),
});

export const completenessFactSchema = z.object({
  key: z.string().trim().min(1).max(120),
  value: z.union([z.string().max(2000), z.number()]),
  unit: z.string().trim().max(20).optional().nullable(),
  documentId: z.string().min(1).max(120),
  page: z.number().int().min(1).max(10_000).optional().nullable(),
});

export const completenessEvaluationSchema = z.object({
  permitTypeCode: z.string().trim().min(1).max(40),
  /** ISO date or timestamp. Defaults to the server clock when omitted. */
  asOf: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}(T[0-9:.]+Z?)?$/, "Use an ISO date (YYYY-MM-DD) or timestamp")
    .optional(),
  answers: z
    .record(z.union([z.string().max(5000), z.number(), z.boolean(), z.null()]))
    .default({})
    .refine((value) => Object.keys(value).length <= 200, "Too many answer fields"),
  documents: z.array(completenessDocumentSchema).max(200).default([]),
  facts: z.array(completenessFactSchema).max(500).default([]),
});

export const permitFilterSchema = z.object({
  q: z.string().max(200).optional(),
  status: z.string().max(400).optional(),
  type: z.string().max(200).optional(),
  department: z.string().max(200).optional(),
  assignee: z.string().max(120).optional(),
  overdue: z.enum(["true", "false"]).optional(),
  view: z.string().max(60).optional(),
  sort: z.string().max(40).optional(),
  dir: z.enum(["asc", "desc"]).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(25),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreatePermitInput = z.infer<typeof createPermitSchema>;
export type PermitFilterInput = z.infer<typeof permitFilterSchema>;
export type CompletenessEvaluationInput = z.infer<typeof completenessEvaluationSchema>;
export type WorkflowGraphInput = z.infer<typeof workflowGraphSchema>;

/** Guard for statuses coming from query strings. */
export function isPermitStatus(value: string): boolean {
  return (PERMIT_STATUSES as readonly string[]).includes(value);
}

/** Finding outcome guard used by the pipeline's output validation. */
export function isAssessmentOutcome(value: string): value is (typeof ASSESSMENT_OUTCOMES)[number] {
  return (ASSESSMENT_OUTCOMES as readonly string[]).includes(value);
}
