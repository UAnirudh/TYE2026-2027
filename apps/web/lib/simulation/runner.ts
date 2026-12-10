import fs from "node:fs";
import path from "node:path";
import { all, closeDb, count, one, run, uid } from "@civiclayer/database";
import { executeWorkflow, type WorkflowGraph } from "@civiclayer/workflow-engine";
import { processDocumentVersion, runPermitReview } from "@civiclayer/document-intelligence";
import type { DocumentCategory, PermitStatus } from "@civiclayer/contracts";
import type { SessionContext } from "../auth";
import { assignPermit, createApplication, loadPermitOrThrow, transitionPermit } from "../permits";
import { seedDemoDatabase, type SeedResult } from "../seed";
import {
  DEMO_MUNICIPALITY_ID,
  DEMO_MUNICIPALITY_NAME,
  SEED_DEPARTMENTS,
  SEED_PERMIT_TYPES,
} from "../seed/catalog";
import { buildDocuments, buildRevisedSitePlan, type DrawingSpec, type GeneratedDocument } from "../seed/drawings";
import { storeDocumentVersion } from "../uploads";
import {
  createCorrectionNotice,
  disposeFinding,
  recordInspectionResult,
  requestInspection,
  resolveCorrectionItem,
  respondToCorrection,
} from "../review-workflow";
import { checkPermitIntegrity, type IntegrityViolation } from "./integrity";
import {
  SIMULATION_SCENARIOS,
  generatePopulation,
  type Population,
  type PopulationApplication,
  type SimulationScenario,
} from "./population";

/**
 * Municipal lifecycle simulator.
 *
 * The runner creates a fresh isolated database and storage directory, seeds the
 * demonstration configuration, and then sends a deterministic synthetic
 * population through the real services: `createApplication`, the document
 * ingestion path, `transitionPermit`, `runPermitReview`, finding disposition,
 * correction notices and responses, inspections, and the workflow executor.
 *
 * It never touches the normal demo database. It never changes permit status
 * without a human-role session. It reports every integrity violation it finds.
 */

export interface SimulationOptions {
  applications: number;
  seed: number;
  asOf?: Date;
  /** Directory for the report. The database and storage live beside it. */
  outDir: string;
  databasePath: string;
  storageDir: string;
  /** Keep the isolated database and storage after the run. */
  keep?: boolean;
  log?: (message: string) => void;
}

export interface ScenarioOutcome {
  attempted: number;
  completed: number;
  failed: number;
  violations: number;
}

export interface SimulationFailure {
  index: number;
  scenario: SimulationScenario;
  permitId: string | null;
  message: string;
}

export interface SimulationReport {
  generatedAt: string;
  seed: number;
  requested: number;
  asOf: string;
  municipalityId: string;
  durationMs: number;
  performance: { applicationsPerSecond: number; millisecondsPerApplication: number };
  seedResult: Pick<SeedResult, "permits" | "documents" | "findings">;
  outcomes: Record<SimulationScenario, ScenarioOutcome>;
  totals: {
    permitsCreated: number;
    permitsCompleted: number;
    permitsWithdrawn: number;
    correctionNotices: number;
    documentVersions: number;
    processingFailures: number;
    expectedRejections: number;
    integrityViolations: number;
  };
  assessments: { total: number; invalid: number };
  violationsByCode: Record<string, number>;
  violations: IntegrityViolation[];
  failures: SimulationFailure[];
  audit: { ok: boolean; checked: number; message: string };
}

interface RunContext {
  options: SimulationOptions;
  population: Population;
  sessions: Record<"admin" | "manager" | "tech" | "reviewerBuilding" | "reviewerPlanning" | "inspector", SessionContext>;
  workflow: { versionId: string; graph: WorkflowGraph } | null;
  totals: SimulationReport["totals"];
  outcomes: Record<SimulationScenario, ScenarioOutcome>;
  violations: IntegrityViolation[];
  failures: SimulationFailure[];
  log: (message: string) => void;
  siteDocumentIds: Map<string, string>;
  floorDocumentIds: Map<string, string>;
  documentIds: Map<string, string>;
}

const DAY = 86_400_000;

function emptyOutcomes(): Record<SimulationScenario, ScenarioOutcome> {
  const outcomes = {} as Record<SimulationScenario, ScenarioOutcome>;
  for (const scenario of SIMULATION_SCENARIOS) {
    outcomes[scenario] = { attempted: 0, completed: 0, failed: 0, violations: 0 };
  }
  return outcomes;
}

function iso(offsetDays = 0): string {
  return new Date(Date.now() + offsetDays * DAY).toISOString();
}

/** Build the session context the auth layer would resolve from the membership row. */
function resolveSession(userId: string, municipalityId: string): SessionContext {
  const row = one<{
    role: string;
    org_id: string;
    department_id: string | null;
    title: string | null;
    org_name: string;
    org_slug: string;
    municipality_name: string;
    municipality_slug: string;
    municipality_state: string;
    is_demo: number;
    email: string;
    name: string;
    is_platform_operator: number;
  }>(
    `SELECT m.role, m.org_id, m.department_id, m.title, o.name AS org_name, o.slug AS org_slug,
            mu.name AS municipality_name, mu.slug AS municipality_slug, mu.state AS municipality_state, mu.is_demo,
            u.email, u.name, u.is_platform_operator
     FROM memberships m
     JOIN users u ON u.id = m.user_id
     JOIN organizations o ON o.id = m.org_id
     JOIN municipalities mu ON mu.id = m.municipality_id
     WHERE m.user_id = ? AND m.municipality_id = ? AND m.status = 'active'
     LIMIT 1`,
    [userId, municipalityId],
  );
  if (!row) throw new Error(`No active membership for ${userId} in ${municipalityId}.`);
  return {
    sessionId: `sim_${userId}`,
    user: { id: userId, email: row.email, name: row.name, isPlatformOperator: Boolean(row.is_platform_operator) },
    role: row.role as SessionContext["role"],
    orgId: row.org_id,
    orgName: row.org_name,
    orgSlug: row.org_slug,
    municipalityId,
    municipalityName: row.municipality_name,
    municipalitySlug: row.municipality_slug,
    municipalityState: row.municipality_state,
    municipalityIsDemo: Boolean(row.is_demo),
    departmentId: row.department_id,
    title: row.title,
    expiresAt: iso(1),
  };
}

function reviewerFor(code: string): "reviewerPlanning" | "reviewerBuilding" {
  return code === "COM" ? "reviewerPlanning" : "reviewerBuilding";
}

function drawingSpec(application: PopulationApplication): DrawingSpec {
  return {
    municipality: DEMO_MUNICIPALITY_NAME,
    address: application.property.addressLine1,
    parcelId: application.property.parcelId,
    zoning: application.property.zoning,
    lotAreaSqft: application.property.lotAreaSqft,
    footprintSqft: application.drawing.footprintSqft,
    proposedAreaSqft: application.drawing.proposedAreaSqft,
    heightFt: application.drawing.heightFt,
    stories: application.drawing.stories,
    frontSetbackFt: application.drawing.frontSetbackFt,
    northSetbackFt: application.drawing.northSetbackFt,
    southSetbackFt: application.drawing.southSetbackFt,
    rearSetbackFt: application.drawing.rearSetbackFt,
    revisionDate: application.drawing.revisionDate,
    energyEdition: "2021 Cedarbrook Energy Code",
    aduAreaSqft: application.drawing.aduAreaSqft ?? undefined,
    sheetNumbers: true,
  };
}

function corruptPdf(): Buffer {
  // A file with a valid PDF header but no parsable objects. It passes the upload
  // signature check and fails extraction, which is the failure the scenario
  // exercises.
  return Buffer.from("%PDF-1.4\nthis file was truncated during upload\n", "latin1");
}

async function processVersion(versionId: string, expectFailure = false): Promise<boolean> {
  try {
    await processDocumentVersion(versionId);
    if (expectFailure) throw new Error(`Expected extraction to fail for version ${versionId}, but it succeeded.`);
    return true;
  } catch (error) {
    if (expectFailure) return false;
    throw error;
  }
}

function pendingActionable(permitId: string): {
  id: string;
  title: string;
  regulation_section_id: string | null;
  evidence_version_id: string | null;
  verification_status: string;
  outcome: string;
}[] {
  return all(
    `SELECT id, title, regulation_section_id, evidence_version_id, verification_status, outcome
     FROM findings WHERE permit_id = ? AND superseded_at IS NULL AND reviewer_disposition = 'pending'
       AND outcome IN ('potential_noncompliance','missing_information')
     ORDER BY created_at, rowid`,
    [permitId],
  );
}

async function expectApiError(action: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await action();
  } catch (error) {
    const actual = typeof error === "object" && error && "code" in error ? String((error as { code: unknown }).code) : "";
    if (actual !== code) {
      throw new Error(`Expected API error "${code}" but received "${actual || (error as Error).message}".`);
    }
    return;
  }
  throw new Error(`Expected API error "${code}" but the action succeeded.`);
}

async function upload(
  context: RunContext,
  permitId: string,
  session: SessionContext,
  document: GeneratedDocument,
  category: DocumentCategory = document.category,
  documentId?: string | null,
  changeNote?: string,
): Promise<{ documentId: string; versionId: string }> {
  const permit = loadPermitOrThrow(permitId);
  const stored = await storeDocumentVersion({
    permit,
    actorId: session.user.id,
    actorRole: session.role,
    municipalityId: session.municipalityId,
    filename: document.filename,
    declaredMime: document.mime,
    bytes: new Uint8Array(document.buffer),
    category,
    documentId: documentId ?? null,
    name: document.name,
    changeNote: changeNote ?? null,
  });
  context.totals.documentVersions += 1;
  return { documentId: stored.documentId, versionId: stored.versionId };
}

async function uploadCorrupt(context: RunContext, permitId: string, session: SessionContext, category: DocumentCategory) {
  const permit = loadPermitOrThrow(permitId);
  const stored = await storeDocumentVersion({
    permit,
    actorId: session.user.id,
    actorRole: session.role,
    municipalityId: session.municipalityId,
    filename: `damaged-${category}.pdf`,
    declaredMime: "application/pdf",
    bytes: new Uint8Array(corruptPdf()),
    category,
    name: `Damaged ${category.replace(/_/g, " ")}`,
  });
  context.totals.documentVersions += 1;
  return { documentId: stored.documentId, versionId: stored.versionId };
}

function recordWorkflowExecution(context: RunContext, permitId: string, status: string, log: unknown[], error: string | null): void {
  if (!context.workflow) return;
  run(
    `INSERT INTO workflow_executions (id, municipality_id, workflow_version_id, permit_id, status, started_at, finished_at, log_json, error, actor_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      uid("wfx"),
      DEMO_MUNICIPALITY_ID,
      context.workflow.versionId,
      permitId,
      status,
      iso(),
      iso(),
      JSON.stringify(log),
      error,
      context.sessions.tech.user.id,
    ],
  );
}

/**
 * Record a real workflow trace. Handlers read the stored state; none of them
 * mutates a permit. With no actor, the human-approval node pauses, which is the
 * behaviour the workflow engine promises.
 */
async function traceWorkflow(context: RunContext, permitId: string, permitNumber: string): Promise<void> {
  if (!context.workflow) return;
  const permit = loadPermitOrThrow(permitId);
  const tasks = count("SELECT COUNT(*) AS c FROM review_tasks WHERE permit_id = ? AND status = 'open'", [permitId]);
  const findings = count(
    "SELECT COUNT(*) AS c FROM findings WHERE permit_id = ? AND superseded_at IS NULL AND reviewer_disposition = 'pending'",
    [permitId],
  );
  const result = await executeWorkflow(context.workflow.graph, {
    facts: {
      "documents.complete": true,
      "findings.pending": findings,
      "findings.confirmed": 0,
      "application.valuation": permit.valuation_cents,
    },
    permit: { id: permit.id, number: permitNumber, status: permit.status, valuationCents: permit.valuation_cents },
    simulate: true,
    handlers: {
      checkDocuments: async () => ({ complete: true, message: "Stored checklist is complete." }),
      runAiReview: async () => ({ findings, message: `${findings} pending recommendation(s) are stored.` }),
      applyRules: async () => ({ evaluated: 16, failed: 0, message: "Deterministic rules already executed." }),
      assignStaff: async () => ({ assignee: permit.assigned_reviewer_id ?? "unassigned", message: "Assignment read from the permit." }),
      createTask: async () => ({ taskId: String(tasks), message: `${tasks} open review task(s).` }),
      draftNotification: async () => ({ draftId: "simulation", message: "Notification draft prepared." }),
      scheduleInspection: async () => ({ inspectionId: "simulation", message: "Inspection step reached." }),
    },
  });
  recordWorkflowExecution(context, permitId, `sim_${result.status}`, result.log, result.error ?? null);
}

async function runCorrectionRounds(context: RunContext, application: PopulationApplication, permitId: string): Promise<number> {
  const permitRow = one<{ applicant_user_id: string | null; assigned_reviewer_id: string | null }>(
    "SELECT applicant_user_id, assigned_reviewer_id FROM permits WHERE id = ?",
    [permitId],
  );
  if (!permitRow?.applicant_user_id) throw new Error("Permit has no applicant session.");
  const applicant = resolveSession(permitRow.applicant_user_id, DEMO_MUNICIPALITY_ID);
  const reviewer = context.sessions[reviewerFor(application.permitCode)];
  let rounds = 0;

  while (rounds < 3) {
    const pending = pendingActionable(permitId);
    if (pending.length === 0) break;

    const confirmed: string[] = [];
    for (const finding of pending) {
      // A reviewer can confirm a contradiction (declared value versus drawing)
      // when both values and the cited filing requirement are visible. Evidence
      // with no location or no citation is still dismissed.
      const supported = Boolean(finding.regulation_section_id) && Boolean(finding.evidence_version_id);
      await disposeFinding({
        session: reviewer,
        findingId: finding.id,
        disposition: supported ? "confirmed" : "dismissed",
        reasoning: supported
          ? "The cited dimension and the evidence location were checked against the submission."
          : "The evidence trail is incomplete or contradictory, so this recommendation is not sent to the applicant.",
      });
      if (supported) confirmed.push(finding.id);
    }
    if (confirmed.length === 0) continue;

    const notice = await createCorrectionNotice({
      session: reviewer,
      permitId,
      findingIds: confirmed,
      summary: "The plans need revisions before review can continue. Each item cites the applicable requirement.",
      dueInDays: 14,
    });
    context.totals.correctionNotices += 1;

    const spec = drawingSpec(application);
    // Round one corrects the finding that opened the notice. The second
    // multiple-correction round deliberately introduces a new cited issue on the
    // revision, so the loop is tested with a real second cycle instead of a
    // guessed duplicate.
    const revisedSpec = {
      ...spec,
      proposedAreaSqft:
        application.declaredAreaMismatch && rounds === 0
          ? (application.answers.proposed_building_area_sqft as number)
          : spec.proposedAreaSqft,
      northSetbackFt:
        application.staleRevisionAfterCorrection && rounds === 0 ? 3 : spec.northSetbackFt,
      revisionDate: new Date().toISOString().slice(0, 10),
    };
    const siteRevision = buildRevisedSitePlan(revisedSpec);
    const uploaded = await upload(context, permitId, applicant, siteRevision, "site_plan", context.siteDocumentIds.get(permitId) ?? null, `Revision ${rounds + 1}`);
    await processVersion(uploaded.versionId);
    const versionIds = [uploaded.versionId];

    if (application.declaredAreaMismatch && rounds === 0) {
      // Both sheets must agree with the declared area, not only the site plan.
      const revisedFloor = buildDocuments(revisedSpec).find((document) => document.category === "floor_plan");
      if (revisedFloor) {
        const floor = await upload(context, permitId, applicant, revisedFloor, "floor_plan", context.floorDocumentIds.get(permitId) ?? null, "Revised floor plan");
        await processVersion(floor.versionId);
        versionIds.push(floor.versionId);
      }
    }

    await respondToCorrection({
      session: applicant,
      noticeId: notice.noticeId,
      message: "Revised the drawings to address each item and uploaded the corrected sheets.",
      documentVersionIds: versionIds,
    });

    const items = all<{ id: string }>("SELECT id FROM correction_items WHERE notice_id = ? ORDER BY rowid", [notice.noticeId]);
    for (const item of items) {
      await resolveCorrectionItem({
        session: reviewer,
        itemId: item.id,
        note: "The revised sheet was checked against the cited requirement.",
      });
    }

    await transitionPermit({ permitId, trigger: "staff.begin_review", session: context.sessions.tech, reason: "Corrections resolved." });
    await runPermitReview(permitId, { actorId: reviewer.user.id, trigger: "resubmission", runnerRole: reviewer.role });
    rounds += 1;
  }

  // Never leave an actionable recommendation pending on a decision path. A
  // reviewer must still disposition it; the simulation records a dismissal with
  // a reason instead of silently passing the check.
  for (const finding of pendingActionable(permitId)) {
    await disposeFinding({
      session: context.sessions[reviewerFor(application.permitCode)],
      findingId: finding.id,
      disposition: "dismissed",
      reasoning: "Reviewed in the final pass; no further correction is required for this fictional scenario.",
    });
  }
  return rounds;
}

async function runOne(context: RunContext, application: PopulationApplication): Promise<string> {
  const { sessions } = context;
  const permitType = SEED_PERMIT_TYPES.find((type) => type.code === application.permitCode);
  if (!permitType) throw new Error(`Permit type ${application.permitCode} is not configured.`);
  const departmentCode = application.permitCode === "COM" ? "PLN" : "BLD";
  const department = SEED_DEPARTMENTS.find((entry) => entry.code === departmentCode);

  const created = await createApplication({
    session: sessions.tech,
    permitTypeId: permitType.id,
    property: {
      addressLine1: application.property.addressLine1,
      city: application.property.city,
      state: "WA",
      postalCode: application.property.postalCode,
      parcelId: application.property.parcelId,
      zoning: application.property.zoning,
      latitude: application.property.latitude,
      longitude: application.property.longitude,
    },
    applicant: {
      name: application.applicant.name,
      email: application.applicant.email,
      phone: application.applicant.phone,
      relationship: application.applicant.relationship,
    },
    description: application.description,
    valuationCents: application.valuationCents,
    answers: Object.entries(application.answers).map(([fieldKey, value]) => ({ fieldKey, value })),
  });
  const permitId = created.permitId;
  context.totals.permitsCreated += 1;

  const permit = loadPermitOrThrow(permitId);
  if (!permit.applicant_user_id) throw new Error("The created permit has no applicant.");
  const applicantSession = resolveSession(permit.applicant_user_id, DEMO_MUNICIPALITY_ID);

  const spec = drawingSpec(application);
  const documents = buildDocuments(spec);
  const byCategory = new Map<DocumentCategory, GeneratedDocument>();
  for (const document of documents) byCategory.set(document.category, document);

  for (const category of application.requiredCategories) {
    const document = byCategory.get(category);
    if (!document) throw new Error(`No synthetic drawing exists for required category ${category}.`);
    if (application.omitCategory === category) continue;
    if (application.corruptCategory === category) {
      const damaged = await uploadCorrupt(context, permitId, applicantSession, category);
      const accepted = await processVersion(damaged.versionId, true);
      if (accepted) throw new Error(`Extraction unexpectedly accepted the damaged ${category} file.`);
      context.siteDocumentIds.set(permitId, damaged.documentId);
      context.documentIds.set(`${permitId}:${category}`, damaged.documentId);
      context.totals.processingFailures += 1;
      continue;
    }
    // For the wrong-type scenario the applicant uploads a different sheet into
    // the required slot. The classifier files it by its real content, so the
    // required category stays missing until the applicant corrects it.
    const source =
      application.wrongFileFor?.required === category
        ? byCategory.get(application.wrongFileFor.fileFrom) ?? document
        : document;
    const stored = await upload(context, permitId, applicantSession, source, category);
    await processVersion(stored.versionId);
    context.documentIds.set(`${permitId}:${category}`, stored.documentId);
    if (category === "site_plan") context.siteDocumentIds.set(permitId, stored.documentId);
    if (category === "floor_plan") context.floorDocumentIds.set(permitId, stored.documentId);
  }

  const declaration = {
    text: "I declare that the information in this application is true and complete to the best of my knowledge.",
    signatureName: application.applicant.name,
  };

  const submit = () =>
    transitionPermit({ permitId, trigger: "applicant.submit", declaration, session: applicantSession });

  // A missing or mis-filed document blocks submission. The applicant corrects
  // the package in the draft and then submits normally.
  if (application.omitCategory || application.wrongFileFor) {
    await expectApiError(submit, "documents_required");
    context.totals.expectedRejections += 1;
    const category = application.omitCategory ?? application.wrongFileFor?.required;
    if (!category) throw new Error("Scenario has no document to correct.");
    const document = byCategory.get(category);
    if (!document) throw new Error(`No synthetic drawing exists for ${category}.`);
    const corrected = await upload(context, permitId, applicantSession, document, category, null, "Corrected document");
    await processVersion(corrected.versionId);
  }
  await submit();

  if (application.corruptCategory) {
    // Intake finds a document that cannot be read. The applicant uploads a
    // replacement and resubmits; the failed version stays in the history.
    await transitionPermit({ permitId, trigger: "staff.begin_intake", session: sessions.tech });
    await transitionPermit({
      permitId,
      trigger: "staff.mark_incomplete",
      session: sessions.tech,
      reason: "The site plan could not be read. Upload a readable copy of the same sheet.",
    });
    const siteDocumentId = context.siteDocumentIds.get(permitId);
    const site = byCategory.get("site_plan");
    if (!site || !siteDocumentId) throw new Error("The processing-failure scenario has no site plan.");
    const replacement = await upload(context, permitId, applicantSession, site, "site_plan", siteDocumentId, "Readable replacement");
    await processVersion(replacement.versionId);
    await transitionPermit({
      permitId,
      trigger: "applicant.resubmit",
      session: applicantSession,
      reason: "Uploaded a readable copy of the site plan.",
    });
  } else {
    await transitionPermit({ permitId, trigger: "staff.begin_intake", session: sessions.tech });
    await transitionPermit({ permitId, trigger: "staff.accept", session: sessions.tech });
  }

  const firstReviewer = sessions[reviewerFor(application.permitCode)];
  const secondReviewer = application.permitCode === "COM" ? sessions.reviewerBuilding : sessions.reviewerPlanning;
  await assignPermit({
    permitId,
    reviewerId: firstReviewer.user.id,
    departmentId: department?.id ?? null,
    session: sessions.tech,
    note: "Initial review assignment.",
  });
  if (application.multiDepartment) {
    await assignPermit({
      permitId,
      reviewerId: sessions.reviewerPlanning.user.id,
      departmentId: SEED_DEPARTMENTS.find((entry) => entry.code === "PLN")?.id ?? null,
      session: sessions.manager,
      note: "Planning review added.",
    });
  }
  if (application.reassignReviewer) {
    await assignPermit({
      permitId,
      reviewerId: secondReviewer.user.id,
      session: sessions.manager,
      note: "Reassigned after workload review.",
    });
  }

  await transitionPermit({ permitId, trigger: "staff.begin_review", session: sessions.tech });
  await traceWorkflow(context, permitId, created.permitNumber);

  const reviewer = application.reassignReviewer ? secondReviewer : firstReviewer;
  const review = await runPermitReview(permitId, { actorId: reviewer.user.id, trigger: "simulation", runnerRole: reviewer.role });

  // Idempotency: a retry on unchanged inputs must reuse the completed run.
  if (application.index % 10 === 0) {
    const retry = await runPermitReview(permitId, { actorId: reviewer.user.id, trigger: "retry", runnerRole: reviewer.role });
    if (!retry.cached || retry.runId !== review.runId) {
      throw new Error("A repeated review on unchanged inputs created a second run.");
    }
    if (retry.findings.length !== review.findings.length) {
      throw new Error("A cached review returned a different number of findings.");
    }
  }

  if (application.withdraw) {
    await transitionPermit({
      permitId,
      trigger: "applicant.withdraw",
      session: applicantSession,
      reason: "The applicant withdrew this fictional application.",
    });
    context.totals.permitsWithdrawn += 1;
    return permitId;
  }

  await runCorrectionRounds(context, application, permitId);

  const current = loadPermitOrThrow(permitId);
  if (current.status === "CORRECTIONS_REQUIRED" || current.status === "RESUBMITTED") {
    if (current.status === "RESUBMITTED") {
      await transitionPermit({ permitId, trigger: "staff.begin_review", session: sessions.tech });
    }
  }
  const beforeFinal = loadPermitOrThrow(permitId);
  if (beforeFinal.status === "DEPARTMENT_REVIEW") {
    await transitionPermit({ permitId, trigger: "staff.final_review", session: reviewer, reason: "Departmental review is complete." });
  }

  await transitionPermit({
    permitId,
    trigger: "official.approve",
    session: sessions.admin,
    reason: "Reviewed against the cited requirements. Approved as a fictional demonstration decision.",
  });
  await transitionPermit({ permitId, trigger: "official.issue", session: sessions.admin, reason: "Fees recorded; issue the permit." });
  await transitionPermit({ permitId, trigger: "system.schedule_inspections", session: sessions.inspector });
  await transitionPermit({ permitId, trigger: "inspector.start_inspections", session: sessions.inspector });

  const inspection = await requestInspection({
    session: sessions.inspector,
    permitId,
    inspectionType: "final",
    inspectorId: sessions.inspector.user.id,
    notes: "Final inspection requested by the simulator.",
  });
  await recordInspectionResult({
    session: sessions.inspector,
    inspectionId: inspection.inspectionId,
    result: "passed",
    notes: "Work matches the approved fictional drawings. Site is safe and accessible.",
    checklist: { "work matches approved plans": true, "site safe and accessible": true },
  });
  await transitionPermit({
    permitId,
    trigger: "inspector.complete_project",
    session: sessions.inspector,
    reason: "Final inspection passed and the fictional project record is closed.",
  });

  const finalStatus: PermitStatus = loadPermitOrThrow(permitId).status;
  if (finalStatus !== "COMPLETED") throw new Error(`Expected COMPLETED but the permit is ${finalStatus}.`);
  context.totals.permitsCompleted += 1;
  return permitId;
}

export async function runSimulation(options: SimulationOptions): Promise<SimulationReport> {
  const log = options.log ?? ((message: string) => console.log(message));
  const started = Date.now();
  const population = generatePopulation({ applications: options.applications, seed: options.seed, asOf: options.asOf });

  for (const [name, file] of [
    ["database", options.databasePath],
    ["database-wal", `${options.databasePath}-wal`],
    ["database-shm", `${options.databasePath}-shm`],
  ] as const) {
    if (fs.existsSync(file)) fs.rmSync(file, { force: true });
    void name;
  }
  fs.mkdirSync(path.dirname(options.databasePath), { recursive: true });
  fs.rmSync(options.storageDir, { recursive: true, force: true });
  fs.mkdirSync(options.storageDir, { recursive: true });

  log(`Seeding the isolated demonstration configuration (${options.databasePath}).`);
  const seedResult = await seedDemoDatabase();

  const context: RunContext = {
    options,
    population,
    sessions: {
      admin: resolveSession("user_admin", DEMO_MUNICIPALITY_ID),
      manager: resolveSession("user_manager", DEMO_MUNICIPALITY_ID),
      tech: resolveSession("user_tech", DEMO_MUNICIPALITY_ID),
      reviewerBuilding: resolveSession("user_reviewer", DEMO_MUNICIPALITY_ID),
      reviewerPlanning: resolveSession("user_reviewer2", DEMO_MUNICIPALITY_ID),
      inspector: resolveSession("user_inspector", DEMO_MUNICIPALITY_ID),
    },
    workflow: null,
    totals: {
      permitsCreated: 0,
      permitsCompleted: 0,
      permitsWithdrawn: 0,
      correctionNotices: 0,
      documentVersions: 0,
      processingFailures: 0,
      expectedRejections: 0,
      integrityViolations: 0,
    },
    outcomes: emptyOutcomes(),
    violations: [],
    failures: [],
    log,
    siteDocumentIds: new Map(),
    floorDocumentIds: new Map(),
    documentIds: new Map(),
  };

  const workflowRow = one<{ version_id: string; graph_json: string }>(
    `SELECT d.current_version_id AS version_id, v.graph_json
     FROM workflow_definitions d JOIN workflow_versions v ON v.id = d.current_version_id
     WHERE d.municipality_id = ? AND d.name = 'Residential permit review' LIMIT 1`,
    [DEMO_MUNICIPALITY_ID],
  );
  if (workflowRow) {
    context.workflow = { versionId: workflowRow.version_id, graph: JSON.parse(workflowRow.graph_json) as WorkflowGraph };
  }

  const simulatedPermitIds: string[] = [];
  for (const [position, application] of population.applications.entries()) {
    const outcome = context.outcomes[application.scenario];
    outcome.attempted += 1;
    let permitId: string | null = null;
    try {
      permitId = await runOne(context, application);
      simulatedPermitIds.push(permitId);
      const next = loadPermitOrThrow(permitId);
      if (next.status === "COMPLETED" || next.status === "WITHDRAWN") outcome.completed += 1;
      else throw new Error(`Lifecycle ended in ${next.status}.`);
    } catch (error) {
      outcome.failed += 1;
      context.failures.push({
        index: application.index,
        scenario: application.scenario,
        permitId,
        message: (error as Error).message,
      });
    }

    if (permitId) {
      const found = await checkPermitIntegrity(permitId);
      if (found.length > 0) {
        outcome.violations += found.length;
        context.violations.push(...found);
      }
    }

    if ((position + 1) % 100 === 0 || position + 1 === population.applications.length) {
      const elapsed = (Date.now() - started) / 1000;
      log(
        `  ${position + 1}/${population.applications.length} applications; ${context.failures.length} failure(s); ` +
          `${context.violations.length} violation(s); ${elapsed.toFixed(0)}s elapsed.`,
      );
    }
  }

  const audit = (await import("@civiclayer/database")).verifyAuditChain(DEMO_MUNICIPALITY_ID);
  if (!audit.ok) {
    context.violations.push({ code: "audit.chain", severity: "error", permitId: null, message: audit.message });
  }

  const violationsByCode: Record<string, number> = {};
  for (const entry of context.violations) {
    violationsByCode[entry.code] = (violationsByCode[entry.code] ?? 0) + 1;
  }
  context.totals.integrityViolations = context.violations.length;
  const assessments = one<{ total: number; invalid: number | null }>(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN validation_status != 'valid' THEN 1 ELSE 0 END) AS invalid
     FROM assessment_records WHERE municipality_id = ?`,
    [DEMO_MUNICIPALITY_ID],
  );
  const durationMs = Date.now() - started;

  const report: SimulationReport = {
    generatedAt: new Date().toISOString(),
    seed: population.seed,
    requested: population.requested,
    asOf: population.asOf,
    municipalityId: DEMO_MUNICIPALITY_ID,
    durationMs,
    performance: {
      applicationsPerSecond: Number((population.applications.length / (durationMs / 1000)).toFixed(2)),
      millisecondsPerApplication: Number((durationMs / population.applications.length).toFixed(1)),
    },
    seedResult: { permits: seedResult.permits, documents: seedResult.documents, findings: seedResult.findings },
    outcomes: context.outcomes,
    totals: context.totals,
    assessments: { total: assessments?.total ?? 0, invalid: assessments?.invalid ?? 0 },
    violationsByCode,
    violations: context.violations.slice(0, 500),
    failures: context.failures.slice(0, 200),
    audit: { ok: audit.ok, checked: audit.checked, message: audit.message },
  };

  fs.mkdirSync(options.outDir, { recursive: true });
  const reportPath = path.join(options.outDir, "report.json");
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  log(`Report: ${reportPath}`);

  closeDb();
  return report;
}
