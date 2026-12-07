import { getDb, all, count, json, nowIso, one, run, tx, uid } from "@civiclayer/database";
import { appendAuditEvent, notify } from "@civiclayer/database";
import type { DocumentCategory, PermitStatus } from "@civiclayer/contracts";
import { hashPassword } from "@civiclayer/auth";
import { buildRuleLibrary, DEFAULT_LIMITS, type ComplianceRule } from "@civiclayer/rules-engine";
import {
  indexRegulationSection,
  processDocumentVersion,
  runPermitReview,
  runRulesEvaluation,
} from "@civiclayer/document-intelligence";
import { getStorage, newStorageKey } from "@civiclayer/integrations";
import { RESIDENTIAL_REVIEW_WORKFLOW, ADU_FAST_TRACK_WORKFLOW } from "@civiclayer/workflow-engine";
import {
  DEMO_DATA_NOTICE,
  DEMO_MUNICIPALITY_ID,
  DEMO_MUNICIPALITY_NAME,
  DEMO_MUNICIPALITY_SLUG,
  DEMO_ORG_ID,
  DEMO_STATE,
  SEED_ADDRESSES,
  SEED_APPLICANTS,
  SEED_DEPARTMENTS,
  SEED_EVALUATION_CASES,
  SEED_PERMIT_TYPES,
  SEED_PLATFORM_USER,
  SEED_STAFF,
} from "./catalog";
import { RULE_SECTION_MAP, SEED_REGULATIONS } from "./regulations";
import { buildDocuments, buildRevisedSitePlan, type DrawingSpec } from "./drawings";
import { seedServiceRequests } from "./service-requests";
import { SECOND_TENANT, seedSecondMunicipality } from "./second-municipality";

/* -------------------------------------------------------------------------- */
/* Deterministic helpers                                                       */
/* -------------------------------------------------------------------------- */

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20261207);
const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
const between = (min: number, max: number) => Math.round(min + rng() * (max - min));
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const addDays = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();

const STATUS_PLAN: [PermitStatus, number][] = [
  ["DRAFT", 10],
  ["SUBMITTED", 9],
  ["INTAKE_REVIEW", 7],
  ["INCOMPLETE", 5],
  ["ACCEPTED", 6],
  ["DEPARTMENT_REVIEW", 16],
  ["CORRECTIONS_REQUIRED", 8],
  ["RESUBMITTED", 4],
  ["FINAL_REVIEW", 7],
  ["APPROVED", 8],
  ["ISSUED", 14],
  ["INSPECTION_PENDING", 5],
  ["INSPECTIONS_IN_PROGRESS", 5],
  ["COMPLETED", 12],
  ["WITHDRAWN", 3],
  ["DENIED", 2],
  ["EXPIRED", 2],
  ["ON_HOLD", 2],
  ["APPEALED", 1],
];

const OPEN_STATUSES = new Set<PermitStatus>([
  "SUBMITTED",
  "INTAKE_REVIEW",
  "INCOMPLETE",
  "ACCEPTED",
  "DEPARTMENT_REVIEW",
  "CORRECTIONS_REQUIRED",
  "RESUBMITTED",
  "FINAL_REVIEW",
  "APPROVED",
  "ISSUED",
  "INSPECTION_PENDING",
  "INSPECTIONS_IN_PROGRESS",
  "ON_HOLD",
  "APPEALED",
]);

function submittedAgeFor(status: PermitStatus): number {
  switch (status) {
    case "DRAFT":
      return between(0, 18);
    case "SUBMITTED":
      return between(1, 11);
    case "INTAKE_REVIEW":
      return between(3, 16);
    case "INCOMPLETE":
      return between(5, 28);
    case "ACCEPTED":
      return between(6, 22);
    case "DEPARTMENT_REVIEW":
      return between(12, 52);
    case "CORRECTIONS_REQUIRED":
      return between(16, 64);
    case "RESUBMITTED":
      return between(22, 72);
    case "FINAL_REVIEW":
      return between(28, 78);
    case "APPROVED":
      return between(34, 92);
    case "ISSUED":
      return between(45, 150);
    case "INSPECTION_PENDING":
      return between(50, 135);
    case "INSPECTIONS_IN_PROGRESS":
      return between(65, 165);
    case "COMPLETED":
      return between(85, 255);
    case "WITHDRAWN":
      return between(20, 110);
    case "DENIED":
      return between(45, 140);
    case "EXPIRED":
      return between(210, 300);
    case "ON_HOLD":
      return between(30, 95);
    case "APPEALED":
      return between(55, 130);
    default:
      return 30;
  }
}

function historyPath(status: PermitStatus): PermitStatus[] {
  const base: PermitStatus[] = ["DRAFT", "SUBMITTED"];
  switch (status) {
    case "DRAFT":
      return ["DRAFT"];
    case "SUBMITTED":
      return base;
    case "INTAKE_REVIEW":
      return [...base, "INTAKE_REVIEW"];
    case "INCOMPLETE":
      return [...base, "INTAKE_REVIEW", "INCOMPLETE"];
    case "ACCEPTED":
      return [...base, "INTAKE_REVIEW", "ACCEPTED"];
    case "DEPARTMENT_REVIEW":
      return [...base, "INTAKE_REVIEW", "ACCEPTED", "DEPARTMENT_REVIEW"];
    case "CORRECTIONS_REQUIRED":
      return [...base, "INTAKE_REVIEW", "ACCEPTED", "DEPARTMENT_REVIEW", "CORRECTIONS_REQUIRED"];
    case "RESUBMITTED":
      return [...base, "INTAKE_REVIEW", "ACCEPTED", "DEPARTMENT_REVIEW", "CORRECTIONS_REQUIRED", "RESUBMITTED"];
    case "FINAL_REVIEW":
      return [...base, "INTAKE_REVIEW", "ACCEPTED", "DEPARTMENT_REVIEW", "FINAL_REVIEW"];
    case "APPROVED":
      return [...base, "INTAKE_REVIEW", "ACCEPTED", "DEPARTMENT_REVIEW", "FINAL_REVIEW", "APPROVED"];
    case "ISSUED":
      return [...base, "INTAKE_REVIEW", "ACCEPTED", "DEPARTMENT_REVIEW", "FINAL_REVIEW", "APPROVED", "ISSUED"];
    case "INSPECTION_PENDING":
      return [...historyPath("ISSUED"), "INSPECTION_PENDING"];
    case "INSPECTIONS_IN_PROGRESS":
      return [...historyPath("INSPECTION_PENDING"), "INSPECTIONS_IN_PROGRESS"];
    case "COMPLETED":
      return [...historyPath("INSPECTIONS_IN_PROGRESS"), "COMPLETED"];
    case "DENIED":
      return [...base, "INTAKE_REVIEW", "ACCEPTED", "DEPARTMENT_REVIEW", "DENIED"];
    case "WITHDRAWN":
      return [...base, "WITHDRAWN"];
    case "ON_HOLD":
      return [...base, "INTAKE_REVIEW", "ACCEPTED", "DEPARTMENT_REVIEW", "ON_HOLD"];
    case "EXPIRED":
      return [...historyPath("ISSUED"), "EXPIRED"];
    case "APPEALED":
      return [...historyPath("CORRECTIONS_REQUIRED"), "APPEALED"];
    default:
      return base;
  }
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/* -------------------------------------------------------------------------- */
/* Seed                                                                        */
/* -------------------------------------------------------------------------- */

let seedPromise: Promise<SeedResult> | null = null;

export interface SeedResult {
  seeded: boolean;
  permits: number;
  documents: number;
  findings: number;
  durationMs: number;
  accounts: { email: string; role: string }[];
}

export async function ensureSeeded(force = false): Promise<SeedResult> {
  if (force) {
    seedPromise = null;
  }
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const started = Date.now();
    getDb();
    const existing = count("SELECT COUNT(*) AS c FROM municipalities");
    if (existing > 0 && !force) {
      return {
        seeded: false,
        permits: count("SELECT COUNT(*) AS c FROM permits"),
        documents: count("SELECT COUNT(*) AS c FROM documents"),
        findings: count("SELECT COUNT(*) AS c FROM findings"),
        durationMs: 0,
        accounts: [],
      };
    }
    const result = await seedDemoDatabase();
    return { ...result, durationMs: Date.now() - started };
  })();
  return seedPromise;
}

export async function seedDemoDatabase(): Promise<Omit<SeedResult, "durationMs">> {
  const password = process.env.DEMO_PASSWORD ?? "Demo!Passw0rd";
  const passwordHash = hashPassword(password);
  const now = nowIso();

  if (count("SELECT COUNT(*) AS c FROM municipalities") > 0) {
    // A full demo reset. PRAGMA foreign_keys is a no-op inside a transaction, so
    // it must be toggled before the transaction begins. FTS5 shadow tables are
    // skipped; the virtual table itself is cleared.
    run("PRAGMA foreign_keys = OFF");
    try {
      tx(() => {
        const tables = all<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
        );
        for (const table of tables) {
          if (table.name === "schema_migrations") continue;
          if (/^knowledge_fts_/.test(table.name)) continue;
          run(`DELETE FROM ${table.name}`);
        }
      });
    } finally {
      run("PRAGMA foreign_keys = ON");
    }
  }

  /* ------------------------------ Municipality ---------------------------- */
  tx(() => {
    run(
      "INSERT INTO organizations (id, name, slug, plan, status, created_at) VALUES (?, ?, ?, 'professional', 'active', ?)",
      [DEMO_ORG_ID, DEMO_MUNICIPALITY_NAME, DEMO_MUNICIPALITY_SLUG, now],
    );
    run(
      `INSERT INTO municipalities (id, org_id, name, slug, state, jurisdiction_code, timezone, population, is_demo, data_notice, settings_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'America/Los_Angeles', 28400, 1, ?, ?, ?)`,
      [
        DEMO_MUNICIPALITY_ID,
        DEMO_ORG_ID,
        DEMO_MUNICIPALITY_NAME,
        DEMO_MUNICIPALITY_SLUG,
        DEMO_STATE,
        "CEDARBROOK-WA",
        DEMO_DATA_NOTICE,
        json({
          intakeEmail: "permits@cedarbrook.gov",
          hours: "Mon–Thu 8:00–17:00, Fri 8:00–12:00",
          publicPortal: true,
        }),
        now,
      ],
    );
    run(
      `INSERT INTO tenant_settings (municipality_id, ai_external_processing, ai_provider, retention_years, legal_hold, public_portal_enabled, require_human_approval, notification_email, updated_at)
       VALUES (?, 0, 'local', 7, 0, 1, 1, 1, ?)`,
      [DEMO_MUNICIPALITY_ID, now],
    );

    for (const department of SEED_DEPARTMENTS) {
      run(
        "INSERT INTO departments (id, municipality_id, name, code, description, review_sla_days, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [department.id, DEMO_MUNICIPALITY_ID, department.name, department.code, department.description, department.slaDays, now],
      );
    }

    for (const type of SEED_PERMIT_TYPES) {
      run(
        `INSERT INTO permit_types (id, municipality_id, code, name, category, description, requires_plans, requires_zoning_review,
          sla_days, fee_cents, form_schema_json, required_documents_json, enabled, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          type.id,
          DEMO_MUNICIPALITY_ID,
          type.code,
          type.name,
          type.category,
          type.description,
          type.requiresPlans ? 1 : 0,
          type.requiresZoning ? 1 : 0,
          type.slaDays,
          type.feeCents,
          json(type.form),
          json(type.requiredDocuments),
          now,
        ],
      );
    }

    for (const [key, name, description, enabled] of [
      ["ai_review", "AI-assisted review", "Deterministic rules plus evidence-linked findings.", 1],
      ["workflow_builder", "Workflow builder", "Visual workflow editing with validation and test runs.", 1],
      ["inspections", "Inspections", "Field inspection scheduling and results.", 1],
      ["analytics_forecasting", "Forecasting", "Baseline volume forecasting from historical submissions.", 1],
      ["public_portal_v2", "Public portal v2", "Planned redesign. Not implemented.", 0],
      ["business_licensing", "Business licensing", "Planned module. Not implemented.", 0],
      ["code_enforcement", "Code enforcement", "Planned module. Not implemented.", 0],
    ] as const) {
      run(
        "INSERT INTO feature_flags (id, key, name, description, default_enabled, enabled_org_ids_json, updated_at) VALUES (?, ?, ?, ?, ?, '[]', ?)",
        [uid("flag"), key, name, description, enabled, now],
      );
    }
  });

  /* ---------------------------------- Users ------------------------------- */
  const staffByDepartment = new Map<string, string[]>();
  tx(() => {
    for (const member of SEED_STAFF) {
      run(
        "INSERT INTO users (id, email, name, password_hash, email_verified_at, is_platform_operator, avatar_color, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)",
        [member.id, member.email, member.name, passwordHash, now, member.photoTone ?? "brand", daysAgo(320)],
      );
      run(
        `INSERT INTO memberships (id, user_id, org_id, municipality_id, role, department_id, title, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
        [
          uid("mem"),
          member.id,
          DEMO_ORG_ID,
          DEMO_MUNICIPALITY_ID,
          member.role,
          member.departmentCode
            ? (SEED_DEPARTMENTS.find((department) => department.code === member.departmentCode)?.id ?? null)
            : null,
          member.title,
          daysAgo(300),
        ],
      );
      if (member.departmentCode) {
        const list = staffByDepartment.get(member.departmentCode) ?? [];
        list.push(member.id);
        staffByDepartment.set(member.departmentCode, list);
      }
    }

    for (const applicant of SEED_APPLICANTS) {
      run(
        "INSERT INTO users (id, email, name, password_hash, email_verified_at, is_platform_operator, avatar_color, created_at) VALUES (?, ?, ?, ?, ?, 0, 'neutral', ?)",
        [applicant.id, applicant.email, applicant.name, passwordHash, now, daysAgo(between(30, 240))],
      );
      run(
        `INSERT INTO memberships (id, user_id, org_id, municipality_id, role, department_id, title, status, created_at)
         VALUES (?, ?, ?, ?, 'applicant', NULL, NULL, 'active', ?)`,
        [uid("mem"), applicant.id, DEMO_ORG_ID, DEMO_MUNICIPALITY_ID, daysAgo(between(30, 240))],
      );
      run(
        `INSERT INTO applicant_profiles (id, user_id, phone, company, address_line1, city, state, postal_code, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'Cedarbrook', ?, '98052', ?, ?)`,
        [
          uid("apr"),
          applicant.id,
          applicant.phone,
          applicant.company ?? null,
          SEED_ADDRESSES[between(0, SEED_ADDRESSES.length - 1)].line1,
          DEMO_STATE,
          now,
          now,
        ],
      );
    }

    run(
      "INSERT INTO organizations (id, name, slug, plan, status, created_at) VALUES ('org_platform', 'CivicLayer Platform', 'civiclayer-platform', 'internal', 'active', ?)",
      [daysAgo(400)],
    );
    run(
      "INSERT INTO users (id, email, name, password_hash, email_verified_at, is_platform_operator, avatar_color, created_at) VALUES (?, ?, ?, ?, ?, 1, 'neutral', ?)",
      [SEED_PLATFORM_USER.id, SEED_PLATFORM_USER.email, SEED_PLATFORM_USER.name, passwordHash, now, daysAgo(400)],
    );
    run(
      "INSERT INTO memberships (id, user_id, org_id, municipality_id, role, department_id, title, status, created_at) VALUES (?, ?, 'org_platform', NULL, 'platform_operator', NULL, 'Platform Operations', 'active', ?)",
      [uid("mem"), SEED_PLATFORM_USER.id, daysAgo(400)],
    );
  });

  /* ------------------------------- Regulations ---------------------------- */
  const sectionIdsByNumber = new Map<string, string>();
  for (const regulation of SEED_REGULATIONS) {
    const regulationId = uid("reg");
    run(
      `INSERT INTO regulations (id, municipality_id, code_ref, title, category, authority_level, source_url, source_name,
        effective_from, effective_to, status, approved_by, approved_at, version, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`,
      [
        regulationId,
        DEMO_MUNICIPALITY_ID,
        regulation.codeRef,
        regulation.title,
        regulation.category,
        regulation.authorityLevel,
        regulation.sourceUrl,
        regulation.sourceName,
        regulation.effectiveFrom,
        regulation.status,
        regulation.status === "approved" ? "user_admin" : null,
        regulation.status === "approved" ? daysAgo(60) : null,
        regulation.version,
        regulation.notes,
        daysAgo(90),
      ],
    );
    const sourceId = uid("src");
    run(
      `INSERT INTO knowledge_sources (id, municipality_id, title, url, kind, status, regulation_id, imported_by, imported_at, checksum, license_note, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'user_admin', ?, ?, ?, ?)`,
      [
        sourceId,
        DEMO_MUNICIPALITY_ID,
        `${regulation.codeRef} ${regulation.title}`,
        regulation.sourceUrl,
        regulation.authorityLevel === "administrative_rule" ? "administrative_rule" : regulation.authorityLevel,
        regulation.status === "approved" ? "approved" : "draft",
        regulationId,
        daysAgo(75),
        `seed-${regulation.codeRef}`,
        "Fictional demonstration text created for this repository. Not a real municipal code.",
        regulation.notes,
      ],
    );

    for (const section of regulation.sections) {
      const sectionId = uid("sec");
      sectionIdsByNumber.set(section.sectionNo, sectionId);
      run(
        `INSERT INTO regulation_sections (id, regulation_id, section_no, heading, text, keywords, embedding_json, embedding_model, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?)`,
        [sectionId, regulationId, section.sectionNo, section.heading, section.text, section.keywords, daysAgo(75)],
      );
      indexRegulationSection({
        regulationId,
        codeRef: regulation.codeRef,
        title: regulation.title,
        sectionId,
        sectionNo: section.sectionNo,
        heading: section.heading,
        text: section.text,
        authorityLevel: regulation.authorityLevel,
        sourceUrl: regulation.sourceUrl,
        effectiveFrom: regulation.effectiveFrom,
        version: regulation.version,
        status: regulation.status,
      });
    }
  }

  /* ---------------------------------- Rules ------------------------------- */
  const library = buildRuleLibrary(DEFAULT_LIMITS);
  const rulesByKey = new Map<string, ComplianceRule>();
  for (const rule of library) {
    const sectionNo = RULE_SECTION_MAP[rule.key];
    const sectionId = sectionNo ? sectionIdsByNumber.get(sectionNo) ?? null : null;
    run(
      `INSERT INTO compliance_rules (id, municipality_id, key, name, description, category, severity, regulation_section_id,
        logic_json, citation_hint, enabled, version, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        uid("rule"),
        DEMO_MUNICIPALITY_ID,
        rule.key,
        rule.name,
        rule.description,
        rule.category,
        rule.severity,
        sectionId,
        json(rule.logic),
        sectionNo ?? null,
        rule.version,
        daysAgo(45),
      ],
    );
    rulesByKey.set(rule.key, rule);
  }

  /* -------------------------------- Workflows ----------------------------- */
  for (const [index, template] of [RESIDENTIAL_REVIEW_WORKFLOW, ADU_FAST_TRACK_WORKFLOW].entries()) {
    const definitionId = uid("wfd");
    const versionId = uid("wfv");
    run(
      `INSERT INTO workflow_definitions (id, municipality_id, name, description, status, current_version_id, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'published', ?, 'user_manager', ?, ?)`,
      [
        definitionId,
        DEMO_MUNICIPALITY_ID,
        index === 0 ? "Residential permit review" : "ADU fast track",
        index === 0
          ? "Standard residential path: intake, AI review, rules, departmental review, correction loop, approval, inspection."
          : "Shorter path for accessory dwelling units with zoning review and a single approval gate.",
        versionId,
        daysAgo(40),
        daysAgo(4),
      ],
    );
    run(
      `INSERT INTO workflow_versions (id, definition_id, version_no, graph_json, status, validation_json, created_by, created_at, published_at)
       VALUES (?, ?, 1, ?, 'published', ?, 'user_manager', ?, ?)`,
      [versionId, definitionId, json(template), json({ valid: true }), daysAgo(40), daysAgo(40)],
    );
  }

  /* -------------------------- Registers and permits ------------------------ */
  const applicantIds = SEED_APPLICANTS.map((applicant) => applicant.id);
  const allPermits: {
    id: string;
    number: string;
    typeId: string;
    typeCode: string;
    status: PermitStatus;
    applicantId: string;
    applicantName: string;
    applicantEmail: string;
    propertyId: string;
    address: string;
    submittedAt: string | null;
    reviewerId: string | null;
    departmentId: string | null;
    valuation: number;
    description: string;
  }[] = [];

  let permitSequence = 0;

  tx(() => {
    for (const [status, repeats] of STATUS_PLAN) {
      for (let instance = 0; instance < repeats; instance += 1) {
        permitSequence += 1;
        const address = SEED_ADDRESSES[(permitSequence * 7 + instance) % SEED_ADDRESSES.length];
        const permitType =
          status === "APPEALED"
            ? SEED_PERMIT_TYPES[2]
            : SEED_PERMIT_TYPES[(permitSequence + instance) % SEED_PERMIT_TYPES.length];
        const applicant = SEED_APPLICANTS[(permitSequence * 3) % applicantIds.length];
        const propertyId = `prop_${slug(address.line1)}_${permitSequence}`;
        const permitId = `permit_${String(permitSequence).padStart(3, "0")}`;
        const year = new Date().getFullYear();
        const permitNumber = `BLD-${year}-${String(permitSequence).padStart(4, "0")}`;
        const submittedDaysAgo = submittedAgeFor(status);
        const submittedAt = status === "DRAFT" ? null : daysAgo(submittedDaysAgo);
        const createdAt = status === "DRAFT" ? daysAgo(between(0, 20)) : addDays(submittedAt!, -2);
        const slaDays = permitType.slaDays;
        const targetReviewAt = submittedAt ? addDays(submittedAt, slaDays) : null;
        const department =
          status === "DRAFT" || status === "SUBMITTED"
            ? null
            : permitType.code === "COM"
              ? SEED_DEPARTMENTS[1]
              : SEED_DEPARTMENTS[0];
        const reviewerPool = department?.code === "PLN" ? ["user_reviewer2"] : ["user_reviewer", "user_manager"];
        const reviewerId =
          department && !["SUBMITTED", "INTAKE_REVIEW", "INCOMPLETE"].includes(status)
            ? pick(reviewerPool)
            : null;
        const valuation = between(18_000, 780_000) * 100;
        const description =
          permitType.code === "ADU"
            ? "Detached accessory dwelling unit at the rear of the lot with a new kitchen, bath, and sleeping loft."
            : permitType.code === "SFR"
              ? "New two-story single-family residence with attached garage, covered porch, and a new driveway."
              : permitType.code === "COM"
                ? "Tenant improvement for a ground-floor cafe: new partitions, service counter, and accessible restroom."
                : permitType.code === "DECK"
                  ? "New 320 square foot deck attached to the rear of the existing dwelling with stairs to grade."
                  : "Interior remodel of the kitchen and bath, new window in the north wall, and upgraded insulation.";

        run(
          `INSERT INTO properties (id, municipality_id, address_line1, city, state, postal_code, parcel_id, zoning, lot_area_sqft,
            year_built, latitude, longitude, data_source, source_updated_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'fixture', ?, ?)`,
          [
            propertyId,
            DEMO_MUNICIPALITY_ID,
            address.line1,
            address.city,
            DEMO_STATE,
            address.postal,
            `${address.parcel}-${String(permitSequence).padStart(2, "0")}`,
            address.zoning,
            address.lotArea,
            between(1948, 2019),
            address.lat,
            address.lng,
            daysAgo(120),
            createdAt,
          ],
        );

        const decidedDaysAgo =
          ["APPROVED", "ISSUED", "COMPLETED", "DENIED", "EXPIRED"].includes(status) && submittedAt
            ? Math.max(3, Math.round(submittedDaysAgo * 0.55))
            : null;
        const decidedAt = decidedDaysAgo ? daysAgo(decidedDaysAgo) : null;
        const issuedAt = ["ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS", "COMPLETED", "EXPIRED"].includes(status)
          ? decidedAt
            ? addDays(decidedAt, 2)
            : daysAgo(submittedDaysAgo * 0.5)
          : null;
        const closedAt = status === "COMPLETED" ? daysAgo(Math.max(1, Math.round(submittedDaysAgo * 0.25))) : null;

        run(
          `INSERT INTO permits (id, municipality_id, permit_number, permit_type_id, property_id, applicant_user_id, applicant_name,
            applicant_email, applicant_phone, applicant_relationship, description, valuation_cents, status, previous_status,
            assigned_reviewer_id, assigned_department_id, priority, submitted_at, target_review_at, decided_at, issued_at,
            expires_at, closed_at, sla_days, ai_summary, risk_level, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
          [
            permitId,
            DEMO_MUNICIPALITY_ID,
            permitNumber,
            permitType.id,
            propertyId,
            applicant.id,
            applicant.name,
            applicant.email,
            applicant.phone,
            applicant.relationship,
            description,
            valuation,
            status,
            reviewerId,
            department?.id ?? null,
            rng() < 0.08 ? "urgent" : rng() < 0.24 ? "high" : "normal",
            submittedAt,
            targetReviewAt,
            decidedAt,
            issuedAt,
            issuedAt ? addDays(issuedAt, 365) : null,
            closedAt,
            slaDays,
            applicant.id,
            createdAt,
            now,
          ],
        );

        // Application answers
        const answers: Record<string, string | number> = {
          relationship: applicant.relationship,
          proposed_use:
            permitType.code === "COM"
              ? "Commercial tenant improvement"
              : permitType.code === "ADU"
                ? "Accessory dwelling"
                : permitType.code === "DECK"
                  ? "Deck / accessory structure"
                  : permitType.code === "SFR"
                    ? "Single-family dwelling"
                    : "Alteration",
          stories: permitType.code === "COM" ? 1 : between(1, 2),
        };
        if (applicant.relationship === "contractor") {
          answers.contractor_license = `CCB-${between(100000, 999999)}`;
        }
        if (["SFR", "RALT", "ADU", "COM"].includes(permitType.code)) {
          answers.proposed_building_area_sqft = between(900, 3200);
          answers.building_height_ft = between(18, 28);
        }
        answers.lot_area_sqft = address.lotArea;
        answers.front_setback_ft = between(12, 24);
        if (permitType.code === "ADU") answers.adu_area_sqft = between(620, 940);
        for (const [key, value] of Object.entries(answers)) {
          run(
            "INSERT INTO application_answers (id, permit_id, field_key, value, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            [uid("ans"), permitId, key, String(value), createdAt, createdAt],
          );
        }

        // Status history
        const path = historyPath(status);
        const span = submittedDaysAgo;
        path.forEach((step, index) => {
          const at =
            step === "DRAFT"
              ? createdAt
              : addDays(createdAt, Math.max(0.2, (span / Math.max(1, path.length - 0.4)) * (index + 0.4)));
          run(
            `INSERT INTO permit_status_history (id, permit_id, from_status, to_status, trigger, actor_user_id, actor_role, reason, metadata_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
            [
              uid("psh"),
              permitId,
              index === 0 ? null : path[index - 1],
              step,
              index === 0 ? "created" : `transition.${step.toLowerCase()}`,
              step === "DRAFT" ? applicant.id : step === "SUBMITTED" || step === "RESUBMITTED" ? applicant.id : reviewerId ?? "user_tech",
              step === "DRAFT" ? "applicant" : step === "SUBMITTED" ? "applicant" : "plan_reviewer",
              step === "INCOMPLETE" ? "Missing site plan and energy documentation." : null,
              at,
            ],
          );
        });

        if (reviewerId) {
          run(
            "INSERT INTO permit_assignments (id, permit_id, user_id, department_id, role, assigned_by, assigned_at) VALUES (?, ?, ?, ?, 'reviewer', 'user_tech', ?)",
            [uid("asm"), permitId, reviewerId, department?.id ?? null, submittedAt ? addDays(submittedAt, 1) : now],
          );
          run(
            `INSERT INTO review_tasks (id, permit_id, department_id, assignee_id, title, kind, status, due_at, created_at)
             VALUES (?, ?, ?, ?, ?, 'review', 'open', ?, ?)`,
            [
              uid("task"),
              permitId,
              department?.id ?? null,
              reviewerId,
              `${permitType.name} plan review`,
              targetReviewAt,
              submittedAt ?? now,
            ],
          );
        }

        // Messages: a realistic internal note and applicant-visible message on a subset
        if (permitSequence % 9 === 0 && submittedAt) {
          run(
            "INSERT INTO messages (id, permit_id, author_user_id, visibility, body, created_at) VALUES (?, ?, ?, 'internal', ?, ?)",
            [uid("msg"), permitId, "user_tech", "Intake checked the checklist; fee calculated from the declared valuation.", daysAgo(submittedDaysAgo - 0.5)],
          );
          run(
            "INSERT INTO messages (id, permit_id, author_user_id, visibility, body, created_at) VALUES (?, ?, ?, 'applicant', ?, ?)",
            [
              uid("msg"),
              permitId,
              "user_tech",
              "Thanks for submitting. We'll contact you here if anything else is needed. You can track progress in your portal.",
              daysAgo(submittedDaysAgo - 0.2),
            ],
          );
        }

        allPermits.push({
          id: permitId,
          number: permitNumber,
          typeId: permitType.id,
          typeCode: permitType.code,
          status,
          applicantId: applicant.id,
          applicantName: applicant.name,
          applicantEmail: applicant.email,
          propertyId,
          address: address.line1,
          submittedAt,
          reviewerId,
          departmentId: department?.id ?? null,
          valuation,
          description,
        });
      }
    }
  });

  // Review targets: most open files have a future target date; a realistic
  // minority are overdue so the queue and KPI cards have something to show.
  const openFiles = all<{ id: string }>(
    "SELECT id FROM permits WHERE status IN ('SUBMITTED','INTAKE_REVIEW','ACCEPTED','DEPARTMENT_REVIEW','CORRECTIONS_REQUIRED','RESUBMITTED','FINAL_REVIEW','ON_HOLD')",
  );
  openFiles.forEach((row, index) => {
    run("UPDATE permits SET target_review_at = ? WHERE id = ?", [
      index % 5 === 0 ? daysAgo(between(1, 9)) : addDays(nowIso(), between(2, 18)),
      row.id,
    ]);
  });

  // The demo applicant owns a few visible applications in mixed states.
  const demoApplicantPermits = allPermits
    .filter((permit) =>
      ["DEPARTMENT_REVIEW", "CORRECTIONS_REQUIRED", "SUBMITTED", "ISSUED", "COMPLETED"].includes(permit.status),
    )
    .slice(0, 6);
  for (const permit of demoApplicantPermits) {
    run("UPDATE permits SET applicant_user_id = 'user_applicant', applicant_name = 'Jordan Reyes', applicant_email = 'jordan.reyes@example.com' WHERE id = ?", [
      permit.id,
    ]);
    permit.applicantId = "user_applicant";
    permit.applicantName = "Jordan Reyes";
    permit.applicantEmail = "jordan.reyes@example.com";
  }

  /* --------------------------- Documents and review ----------------------- */
  const reviewCandidates = allPermits
    .filter((permit) =>
      ["SUBMITTED", "INTAKE_REVIEW", "DEPARTMENT_REVIEW", "CORRECTIONS_REQUIRED", "FINAL_REVIEW", "APPROVED", "ISSUED"].includes(
        permit.status,
      ),
    )
    .slice(0, 10);

  const variants = [
    { name: "side-setback", north: 4, height: 32.5 },
    { name: "missing-energy", skip: ["energy_documentation"] as DocumentCategory[] },
    { name: "lot-coverage", footprintFactor: 1.35 },
    { name: "clean" },
    { name: "address-mismatch", addressSuffix: "B" },
    { name: "missing-site", skip: ["site_plan"] as DocumentCategory[] },
    { name: "adu-too-large", aduArea: 1150 },
    { name: "area-mismatch", declaredArea: 2200 },
    { name: "no-sheet-numbers", sheetNumbers: false },
    { name: "clean-2" },
  ];

  let documentsCreated = 0;
  const reviewSummary: { permitId: string; findings: number; actionable: number }[] = [];

  for (const [index, permit] of reviewCandidates.entries()) {
    const variant = variants[index % variants.length];
    const permitType = SEED_PERMIT_TYPES.find((type) => type.id === permit.typeId) ?? SEED_PERMIT_TYPES[0];
    const addressRecord = SEED_ADDRESSES[index % SEED_ADDRESSES.length];
    const lotArea = addressRecord.lotArea;
    const footprint = Math.round(lotArea * (variant.footprintFactor ? 0.39 * variant.footprintFactor : 0.34));
    const proposedArea = between(2100, 3400);
    const spec: DrawingSpec = {
      municipality: DEMO_MUNICIPALITY_NAME,
      address: variant.addressSuffix ? `${addressRecord.line1} ${variant.addressSuffix}` : permit.address,
      parcelId: `${addressRecord.parcel}-${String(index + 1).padStart(2, "0")}`,
      zoning: addressRecord.zoning,
      lotAreaSqft: lotArea,
      footprintSqft: footprint,
      proposedAreaSqft: proposedArea,
      heightFt: variant.height ?? between(22, 28),
      stories: permitType.code === "COM" ? 1 : 2,
      frontSetbackFt: 18,
      northSetbackFt: variant.north ?? 6,
      southSetbackFt: 7,
      rearSetbackFt: 20,
      revisionDate: daysAgo(variant.name === "clean-2" ? 300 : 40).slice(0, 10),
      energyEdition: "2021 Cedarbrook Energy Code",
      aduAreaSqft: permitType.code === "ADU" ? variant.aduArea ?? between(640, 880) : undefined,
      sheetNumbers: variant.sheetNumbers,
    };

    if (variant.declaredArea) {
      run("UPDATE application_answers SET value = ? WHERE permit_id = ? AND field_key = 'proposed_building_area_sqft'", [
        String(variant.declaredArea),
        permit.id,
      ]);
    }
    if (permitType.code === "ADU" && !variant.aduArea) {
      run(
        "INSERT OR REPLACE INTO application_answers (id, permit_id, field_key, value, created_at, updated_at) VALUES (?, ?, 'adu_area_sqft', ?, ?, ?)",
        [uid("ans"), permit.id, String(spec.aduAreaSqft ?? 760), now, now],
      );
    }

    const generated = buildDocuments(spec).filter(
      (document) =>
        permitType.requiredDocuments.includes(document.category) && !(variant.skip ?? []).includes(document.category),
    );

    let siteDocumentId: string | null = null;
    for (const document of generated) {
      const documentId = uid("doc");
      const versionId = uid("ver");
      const storageKey = newStorageKey(DEMO_MUNICIPALITY_ID, documentId, 1, "pdf");
      await getStorage().put(storageKey, new Uint8Array(document.buffer), document.mime);
      const checksum = (await import("node:crypto"))
        .createHash("sha256")
        .update(document.buffer)
        .digest("hex");
      run(
        `INSERT INTO documents (id, municipality_id, permit_id, name, category, current_version_id, status, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        [documentId, DEMO_MUNICIPALITY_ID, permit.id, document.name, document.category, versionId, permit.applicantId, daysAgo(30), now],
      );
      run(
        `INSERT INTO document_versions (id, document_id, version_no, storage_key, filename, mime_type, size_bytes, checksum_sha256,
          uploaded_by, uploaded_at, processing_status, page_count, used_ocr, supersedes_version_id, change_note)
         VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, 'queued', NULL, 0, NULL, ?)`,
        [
          versionId,
          documentId,
          storageKey,
          document.filename,
          document.mime,
          document.buffer.byteLength,
          checksum,
          permit.applicantId,
          daysAgo(30),
          "Initial submission",
        ],
      );
      try {
        await processDocumentVersion(versionId);
        documentsCreated += 1;
      } catch (error) {
        console.warn(`[seed] document processing failed for ${document.filename}: ${(error as Error).message}`);
      }
      if (document.category === "site_plan") siteDocumentId = documentId;
    }

    // Make the demo statuses consistent with the corrections story.
    if (variant.name === "missing-site" || variant.name === "missing-energy") {
      run("UPDATE permits SET status = 'INTAKE_REVIEW' WHERE id = ?", [permit.id]);
      permit.status = "INTAKE_REVIEW";
    }

    try {
      const review = await runPermitReview(permit.id, { trigger: "seed", actorId: "user_reviewer", runnerRole: "system" });
      reviewSummary.push({
        permitId: permit.id,
        findings: review.findings.length,
        actionable: review.findings.filter(
          (finding) => finding.outcome === "potential_noncompliance" || finding.outcome === "missing_information",
        ).length,
      });
    } catch (error) {
      console.warn(`[seed] review failed for ${permit.number}: ${(error as Error).message}`);
    }

    // A correction response with a revised drawing on one permit.
    if (index === 0 && siteDocumentId) {
      const correctedSpec = { ...spec, northSetbackFt: 6, revisionDate: daysAgo(2).slice(0, 10) };
      const revised = buildRevisedSitePlan(correctedSpec);
      const versionId = uid("ver");
      const storageKey = newStorageKey(DEMO_MUNICIPALITY_ID, siteDocumentId, 2, "pdf");
      await getStorage().put(storageKey, new Uint8Array(revised.buffer), revised.mime);
      const checksum = (await import("node:crypto"))
        .createHash("sha256")
        .update(revised.buffer)
        .digest("hex");
      const previous = one<{ id: string }>("SELECT current_version_id AS id FROM documents WHERE id = ?", [siteDocumentId]);
      run(
        `INSERT INTO document_versions (id, document_id, version_no, storage_key, filename, mime_type, size_bytes, checksum_sha256,
          uploaded_by, uploaded_at, processing_status, page_count, used_ocr, supersedes_version_id, change_note)
         VALUES (?, ?, 2, ?, ?, ?, ?, ?, ?, ?, 'queued', NULL, 0, ?, ?)`,
        [
          versionId,
          siteDocumentId,
          storageKey,
          revised.filename,
          revised.mime,
          revised.buffer.byteLength,
          checksum,
          permit.applicantId,
          daysAgo(2),
          previous?.id ?? null,
          revised.changeNote ?? "Revision 2",
        ],
      );
      run("UPDATE documents SET current_version_id = ?, updated_at = ? WHERE id = ?", [versionId, now, siteDocumentId]);
      try {
        await processDocumentVersion(versionId);
      } catch (error) {
        console.warn(`[seed] revised document processing failed: ${(error as Error).message}`);
      }
      run("UPDATE permits SET status = 'RESUBMITTED', updated_at = ? WHERE id = ?", [now, permit.id]);
      permit.status = "RESUBMITTED";
      run(
        `INSERT INTO permit_status_history (id, permit_id, from_status, to_status, trigger, actor_user_id, actor_role, reason, metadata_json, created_at)
         VALUES (?, ?, 'CORRECTIONS_REQUIRED', 'RESUBMITTED', 'applicant.resubmit', ?, 'applicant', ?, NULL, ?)`,
        [uid("psh"), permit.id, permit.applicantId, "Revised the site plan and responded to the correction notice.", daysAgo(2)],
      );
      try {
        await runPermitReview(permit.id, { trigger: "resubmission", actorId: permit.applicantId, runnerRole: "applicant" });
      } catch (error) {
        console.warn(`[seed] resubmission review failed: ${(error as Error).message}`);
      }
    }
  }

  /* ------------------------- Reviewer dispositions ------------------------- */
  const dispositionPermitIds = all<{ permit_id: string; status: PermitStatus }>(
    `SELECT DISTINCT f.permit_id, p.status FROM findings f JOIN permits p ON p.id = f.permit_id
     WHERE f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL
       AND p.status IN ('SUBMITTED','INTAKE_REVIEW','DEPARTMENT_REVIEW','FINAL_REVIEW','CORRECTIONS_REQUIRED','RESUBMITTED','APPROVED','ISSUED')
     ORDER BY p.updated_at DESC
     LIMIT 4`,
  );
  const dispositionTargets = dispositionPermitIds
    .map((row) => allPermits.find((permit) => permit.id === row.permit_id))
    .filter((permit): permit is (typeof allPermits)[number] => Boolean(permit));

  for (const [index, permit] of dispositionTargets.entries()) {
    const findings = all<{ id: string; title: string; severity: string }>(
      "SELECT id, title, severity FROM findings WHERE permit_id = ? AND reviewer_disposition = 'pending' AND superseded_at IS NULL ORDER BY severity",
      [permit.id],
    );
    const reviewer = permit.departmentId === "dept_planning" ? "user_reviewer2" : "user_reviewer";
    for (const [findingIndex, finding] of findings.entries()) {
      const disposition =
        index === 3 && findingIndex === 0 ? "dismissed" : index === 2 && findingIndex > 1 ? "modified" : "confirmed";
      const reasoning =
        disposition === "dismissed"
          ? "Measured on the revised survey; the dimension in the drawing is within tolerance."
          : disposition === "modified"
            ? "Requirement applies, but the wording was adjusted so the applicant can act on it."
            : "Confirmed against the dimensioned drawing. The cited section applies to this scope.";
      run(
        "UPDATE findings SET reviewer_id = ?, reviewer_disposition = ?, reviewer_reasoning = ?, decided_at = ? WHERE id = ?",
        [reviewer, disposition, reasoning, daysAgo(2), finding.id],
      );
      run(
        "INSERT INTO reviewer_decisions (id, finding_id, reviewer_id, disposition, reasoning, previous_values_json, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)",
        [uid("dec"), finding.id, reviewer, disposition, reasoning, daysAgo(2)],
      );
      appendAuditEvent({
        municipalityId: DEMO_MUNICIPALITY_ID,
        actorUserId: reviewer,
        actorRole: "plan_reviewer",
        action: `finding.${disposition}`,
        entityType: "permit",
        entityId: permit.id,
        metadata: { findingId: finding.id, title: finding.title },
      });
    }
    if (index < 2) {
      // Two applications are moved into corrections so the notice workflow has
      // real, reviewer-confirmed findings to work from.
      run("UPDATE permits SET status = 'CORRECTIONS_REQUIRED', updated_at = ? WHERE id = ?", [now, permit.id]);
      run(
        `INSERT INTO permit_status_history (id, permit_id, from_status, to_status, trigger, actor_user_id, actor_role, reason, metadata_json, created_at)
         VALUES (?, ?, ?, 'CORRECTIONS_REQUIRED', 'staff.request_corrections', ?, 'plan_reviewer', NULL, NULL, ?)`,
        [uid("psh"), permit.id, permit.status, reviewer, daysAgo(2)],
      );
      permit.status = "CORRECTIONS_REQUIRED";
    }
  }

  /* ----------------------------- Correction notices ----------------------- */
  const correctionPermits = allPermits
    .filter((permit) => permit.status === "CORRECTIONS_REQUIRED")
    .slice(0, 2);
  for (const [index, permit] of correctionPermits.entries()) {
    const confirmed = all<{
      id: string;
      title: string;
      explanation: string;
      category: string;
      severity: string;
      rule_key: string | null;
    }>(
      `SELECT id, title, explanation, category, severity, rule_key FROM findings
       WHERE permit_id = ? AND reviewer_disposition IN ('confirmed','modified') AND superseded_at IS NULL
         AND outcome IN ('potential_noncompliance','missing_information') AND regulation_section_id IS NOT NULL`,
      [permit.id],
    );
    if (confirmed.length === 0) continue;
    const noticeId = uid("cor");
    const noticeNumber = `COR-${new Date().getFullYear()}-${String(index + 1).padStart(3, "0")}`;
    const sentAt = daysAgo(4);
    run(
      `INSERT INTO correction_notices (id, municipality_id, permit_id, notice_number, status, summary, created_by, created_at, sent_at, due_at, applicant_response_at, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
      [
        noticeId,
        DEMO_MUNICIPALITY_ID,
        permit.id,
        noticeNumber,
        index === 1 ? "responded" : "sent",
        "The plans need revisions before review can continue. See the items below, each citing the applicable requirement.",
        "user_reviewer",
        daysAgo(5),
        sentAt,
        addDays(sentAt, 14),
      ],
    );
    const itemStatus = index === 1 ? "response_submitted" : "open";
    for (const finding of confirmed.slice(0, 3)) {
      run(
        `INSERT INTO correction_items (id, notice_id, finding_id, department_id, description, required_action, document_category, severity, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uid("cori"),
          noticeId,
          finding.id,
          permit.departmentId,
          `${finding.title}. ${finding.explanation.split("\n")[0]}`,
          "Revise the drawings and upload the corrected sheets, then describe the change in your response.",
          finding.category === "documentation" ? "site_plan" : null,
          finding.severity,
          itemStatus,
        ],
      );
    }
    if (index === 1) {
      run(
        `INSERT INTO correction_responses (id, notice_id, applicant_user_id, message, document_version_ids_json, submitted_at, status)
         VALUES (?, ?, ?, ?, '[]', ?, 'submitted')`,
        [
          uid("crr"),
          noticeId,
          permit.applicantId,
          "Uploaded a revised site plan with the side setback corrected to 6 feet and confirmed the window schedule.",
          daysAgo(1),
        ],
      );
      run("UPDATE correction_notices SET applicant_response_at = ? WHERE id = ?", [daysAgo(1), noticeId]);
      run("UPDATE permits SET status = 'RESUBMITTED' WHERE id = ?", [permit.id]);
      permit.status = "RESUBMITTED";
    }
    notify({
      userId: permit.applicantId,
      municipalityId: DEMO_MUNICIPALITY_ID,
      kind: "action",
      title: index === 1 ? "Correction response received" : "Corrections requested",
      body: `${permit.number} — ${index === 1 ? "your response was received" : "the reviewer requested changes"}.`,
      link: `/portal/applications/${permit.id}`,
    });
  }

  /* -------------------------------- Inspections --------------------------- */
  const inspectionPermits = allPermits.filter((permit) =>
    ["ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS", "COMPLETED"].includes(permit.status),
  );
  const inspectionTypes = ["footing", "framing", "final"] as const;
  for (const permit of inspectionPermits) {
    const count = permit.status === "COMPLETED" ? 2 : between(1, 2);
    for (let i = 0; i < count; i += 1) {
      const inspectionId = uid("ins");
      const type = inspectionTypes[Math.min(i, inspectionTypes.length - 1)];
      const isComplete = permit.status === "COMPLETED";
      const scheduled = daysAgo(between(1, 45));
      run(
        `INSERT INTO inspections (id, municipality_id, permit_id, inspection_type, status, requested_by, scheduled_for, inspector_id, notes, result, completed_at, created_at, reinspection_of)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          inspectionId,
          DEMO_MUNICIPALITY_ID,
          permit.id,
          type,
          isComplete ? "completed" : i === 0 ? "scheduled" : "requested",
          permit.applicantId,
          scheduled,
          isComplete ? "user_inspector" : i === 0 ? "user_inspector" : null,
          type === "final" ? "Confirm final grade, handrails, and smoke alarm interconnection." : "Standard inspection checklist.",
          isComplete ? "passed" : null,
          isComplete ? daysAgo(between(0, 2)) : null,
          daysAgo(40),
        ],
      );
      if (isComplete) {
        run(
          `INSERT INTO inspection_results (id, inspection_id, result, notes, checklist_json, photos_json, recorded_by, recorded_at)
           VALUES (?, ?, 'passed', ?, ?, '[]', 'user_inspector', ?)`,
          [
            uid("inr"),
            inspectionId,
            type === "final"
              ? "Final inspection passed. Smoke alarms tested and interconnected. Site graded away from the foundation."
              : `${type} inspection passed. Work matches the approved drawings.`,
            json({
              "work matches approved plans": true,
              "site safe and accessible": true,
              "corrections required": false,
            }),
            daysAgo(between(0, 2)),
          ],
        );
      }
    }
  }

  /* ---------------------------------- Workflow runs ----------------------- */
  const workflowExecutionPermit = allPermits.find((permit) => permit.status === "RESUBMITTED") ?? allPermits[20];
  if (workflowExecutionPermit) {
    const version = one<{ id: string }>("SELECT current_version_id AS id FROM workflow_definitions ORDER BY created_at LIMIT 1");
    if (version?.id) {
      run(
        `INSERT INTO workflow_executions (id, municipality_id, workflow_version_id, permit_id, status, started_at, finished_at, log_json, error, actor_user_id)
         VALUES (?, ?, ?, ?, 'completed', ?, ?, ?, NULL, 'user_manager')`,
        [
          uid("wfx"),
          DEMO_MUNICIPALITY_ID,
          version.id,
          workflowExecutionPermit.id,
          daysAgo(3),
          daysAgo(3),
          json([
            { nodeId: "start", label: "Start", status: "completed", message: "Workflow started." },
            { nodeId: "submitted", label: "Application submitted", status: "completed", message: "Application received." },
            { nodeId: "docs", label: "Check required documents", status: "completed", message: "Checklist complete." },
            { nodeId: "ai", label: "Run AI review", status: "completed", message: "Findings created for human review." },
            { nodeId: "rules", label: "Apply deterministic rules", status: "completed", message: "Rules evaluated." },
            { nodeId: "approval", label: "Human approval", status: "paused", message: "Awaiting authorised staff." },
          ]),
        ],
      );
    }
  }

  /* ------------------------------- Evaluations ---------------------------- */
  const datasetId = uid("eds");
  run(
    "INSERT INTO evaluation_datasets (id, municipality_id, name, kind, description, is_held_out, created_at) VALUES (?, ?, ?, 'permit_review', ?, 1, ?)",
    [
      datasetId,
      DEMO_MUNICIPALITY_ID,
      "Cedarbrook residential rules — synthetic",
      "Synthetic labelled fixtures covering compliant sets, zoning violations, missing measurements, ADU limits, and stale revisions. A held-out split is kept out of prompt design.",
      daysAgo(20),
    ],
  );
  for (const testCase of SEED_EVALUATION_CASES) {
    run(
      "INSERT INTO evaluation_cases (id, dataset_id, name, category, payload_json, expected_json, split, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [
        uid("edc"),
        datasetId,
        testCase.name,
        testCase.category,
        json({ facts: testCase.facts, rules: testCase.rules }),
        json(testCase.expected),
        testCase.split,
        daysAgo(20),
      ],
    );
  }
  try {
    runRulesEvaluation({ municipalityId: DEMO_MUNICIPALITY_ID, datasetId, actorId: "user_admin" });
  } catch (error) {
    console.warn(`[seed] evaluation run failed: ${(error as Error).message}`);
  }

  /* -------------------------- Notifications and audit --------------------- */
  const openReviews = all<{ permit_id: string; c: number }>(
    "SELECT permit_id, COUNT(*) AS c FROM findings WHERE reviewer_disposition = 'pending' AND superseded_at IS NULL GROUP BY permit_id LIMIT 4",
  );
  for (const [index, row] of openReviews.entries()) {
    const target = ["user_reviewer", "user_reviewer2", "user_manager", "user_tech"][index];
    notify({
      userId: target,
      municipalityId: DEMO_MUNICIPALITY_ID,
      kind: "action",
      title: `${row.c} finding${row.c === 1 ? "" : "s"} awaiting disposition`,
      body: "AI recommendations must be confirmed or dismissed before a correction notice can be sent.",
      link: `/staff/permits/${row.permit_id}/review`,
    });
  }
  notify({
    userId: "user_admin",
    municipalityId: DEMO_MUNICIPALITY_ID,
    kind: "info",
    title: "Weekly operations summary is ready",
    body: "Open permits, median processing time, and overdue reviews are calculated from current records.",
    link: "/staff/analytics",
  });

  for (const permit of allPermits) {
    appendAuditEvent({
      municipalityId: DEMO_MUNICIPALITY_ID,
      actorUserId: permit.applicantId,
      actorRole: "applicant",
      action: permit.status === "DRAFT" ? "permit.draft_created" : "permit.submitted",
      entityType: "permit",
      entityId: permit.id,
      metadata: { permitNumber: permit.number, status: permit.status },
    });
  }
  for (const review of reviewSummary) {
    appendAuditEvent({
      municipalityId: DEMO_MUNICIPALITY_ID,
      actorUserId: "user_reviewer",
      actorRole: "plan_reviewer",
      action: "review.completed",
      entityType: "permit",
      entityId: review.permitId,
      metadata: { findings: review.findings, actionable: review.actionable },
    });
  }

  try {
    seedServiceRequests();
  } catch (error) {
    console.warn(`[seed] service requests failed: ${(error as Error).message}`);
  }

  const secondTenant = await seedSecondMunicipality({ passwordHash });

  const findingsTotal = count("SELECT COUNT(*) AS c FROM findings");
  return {
    seeded: true,
    permits: allPermits.length + secondTenant.permits,
    documents: documentsCreated + secondTenant.documents,
    findings: findingsTotal,
    accounts: [
      { email: "dana.whitfield@cedarbrook.gov", role: "municipality_admin" },
      { email: "marcus.lee@cedarbrook.gov", role: "department_manager" },
      { email: "priya.raman@cedarbrook.gov", role: "plan_reviewer" },
      { email: "tasha.brooks@cedarbrook.gov", role: "permit_technician" },
      { email: "elena.ortiz@cedarbrook.gov", role: "inspector" },
      { email: "ruth.alvarez@cedarbrook.gov", role: "auditor" },
      { email: "jordan.reyes@example.com", role: "applicant" },
      { email: "alex.chen@civiclayer.example", role: "platform_operator" },
      { email: SECOND_TENANT.staffEmail, role: "municipality_admin (Brightwater)" },
      { email: SECOND_TENANT.applicantEmail, role: "applicant (Brightwater)" },
    ],
  };
}
