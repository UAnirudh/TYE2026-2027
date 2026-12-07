import { createHash } from "node:crypto";
import { all, count, json, nowIso, one, parseJson, run, tx, uid } from "./db";

/* -------------------------------------------------------------------------- */
/* Audit trail                                                                 */
/* -------------------------------------------------------------------------- */

export interface AuditInput {
  municipalityId: string | null;
  actorUserId: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

/**
 * Append an audit event, chaining it to the previous event for the tenant.
 * The hash covers the event payload and the previous hash, so deleting or
 * editing a row breaks verification for everything after it.
 */
export function appendAuditEvent(input: AuditInput): { id: string; hash: string } {
  return tx(() => {
    const previous = input.municipalityId
      ? one<{ hash: string }>(
          "SELECT hash FROM audit_events WHERE municipality_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1",
          [input.municipalityId],
        )
      : one<{ hash: string }>("SELECT hash FROM audit_events ORDER BY created_at DESC, rowid DESC LIMIT 1");
    const id = uid("aud");
    const createdAt = nowIso();
    const payload = JSON.stringify({
      id,
      municipalityId: input.municipalityId,
      actorUserId: input.actorUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: input.metadata ?? {},
      createdAt,
    });
    const hash = createHash("sha256").update(`${previous?.hash ?? ""}|${payload}`).digest("hex");
    run(
      `INSERT INTO audit_events (id, municipality_id, actor_user_id, actor_role, action, entity_type, entity_id,
        metadata_json, ip, user_agent, request_id, created_at, prev_hash, hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.municipalityId,
        input.actorUserId,
        input.actorRole,
        input.action,
        input.entityType,
        input.entityId ?? null,
        json(input.metadata ?? {}),
        input.ip ?? null,
        input.userAgent ?? null,
        input.requestId ?? null,
        createdAt,
        previous?.hash ?? null,
        hash,
      ],
    );
    return { id, hash };
  });
}

export interface AuditVerification {
  ok: boolean;
  checked: number;
  brokenAt: string | null;
  message: string;
}

/** Recompute the hash chain for a tenant and report the first broken link. */
export function verifyAuditChain(municipalityId: string): AuditVerification {
  const rows = all<{
    id: string;
    hash: string;
    prev_hash: string | null;
    created_at: string;
    action: string;
    entity_type: string;
    entity_id: string | null;
    actor_user_id: string | null;
    metadata_json: string | null;
  }>(
    `SELECT id, hash, prev_hash, created_at, action, entity_type, entity_id, actor_user_id, metadata_json
     FROM audit_events WHERE municipality_id = ? ORDER BY created_at ASC, rowid ASC`,
    [municipalityId],
  );

  let previous: string | null = null;
  for (const row of rows) {
    const payload = JSON.stringify({
      id: row.id,
      municipalityId,
      actorUserId: row.actor_user_id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      metadata: parseJson<Record<string, unknown>>(row.metadata_json, {}),
      createdAt: row.created_at,
    });
    const expected: string = createHash("sha256").update(`${previous ?? ""}|${payload}`).digest("hex");
    if (expected !== row.hash) {
      return {
        ok: false,
        checked: rows.length,
        brokenAt: row.id,
        message: `Audit chain verification failed at event ${row.id} (${row.action}).`,
      };
    }
    previous = row.hash;
  }

  return {
    ok: true,
    checked: rows.length,
    brokenAt: null,
    message: `${rows.length} audit events verified.`,
  };
}

/* -------------------------------------------------------------------------- */
/* Notifications                                                               */
/* -------------------------------------------------------------------------- */

export function notify(input: {
  userId: string;
  municipalityId?: string | null;
  kind?: "info" | "action" | "warning" | "success";
  title: string;
  body?: string;
  link?: string;
}): string {
  const id = uid("ntf");
  run(
    `INSERT INTO notifications (id, user_id, municipality_id, kind, title, body, link, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.userId,
      input.municipalityId ?? null,
      input.kind ?? "info",
      input.title,
      input.body ?? null,
      input.link ?? null,
      nowIso(),
    ],
  );
  return id;
}

export function unreadNotificationCount(userId: string): number {
  return count("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL", [userId]);
}

/* -------------------------------------------------------------------------- */
/* Permit numbering and access                                                 */
/* -------------------------------------------------------------------------- */

/** Sequential permit numbers per municipality and year: BLD-2026-0042. */
export function nextPermitNumber(municipalityId: string, prefix = "BLD"): string {
  return tx(() => {
    const year = new Date().getUTCFullYear();
    const row = one<{ c: number }>(
      "SELECT COUNT(*) AS c FROM permits WHERE municipality_id = ? AND permit_number LIKE ?",
      [municipalityId, `${prefix}-${year}-%`],
    );
    const next = (row?.c ?? 0) + 1;
    return `${prefix}-${year}-${String(next).padStart(4, "0")}`;
  });
}

export interface PermitAccessRow {
  id: string;
  municipality_id: string;
  applicant_user_id: string | null;
  assigned_reviewer_id: string | null;
  status: string;
  permit_number: string;
}

/** Loads the minimal permit row needed to authorise access. */
export function getPermitAccessRow(permitId: string): PermitAccessRow | null {
  return one<PermitAccessRow>(
    `SELECT id, municipality_id, applicant_user_id, assigned_reviewer_id, status, permit_number
     FROM permits WHERE id = ? AND deleted_at IS NULL`,
    [permitId],
  );
}

/* -------------------------------------------------------------------------- */
/* Background jobs                                                             */
/* -------------------------------------------------------------------------- */

export interface JobRow {
  id: string;
  kind: string;
  municipality_id: string | null;
  payload_json: string;
  status: string;
  attempts: number;
  max_attempts: number;
  run_after: string;
  locked_at: string | null;
  locked_by: string | null;
  idempotency_key: string | null;
  last_error: string | null;
  progress: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export function enqueueJob(input: {
  kind: string;
  municipalityId?: string | null;
  payload: Record<string, unknown>;
  runAfter?: string;
  maxAttempts?: number;
  idempotencyKey?: string;
}): string | null {
  if (input.idempotencyKey) {
    const existing = one<{ id: string; status: string }>("SELECT id, status FROM jobs WHERE idempotency_key = ?", [
      input.idempotencyKey,
    ]);
    if (existing) return existing.id;
  }
  const id = uid("job");
  const now = nowIso();
  run(
    `INSERT INTO jobs (id, kind, municipality_id, payload_json, status, attempts, max_attempts, run_after,
      idempotency_key, progress, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'queued', 0, ?, ?, ?, 0, ?, ?)`,
    [
      id,
      input.kind,
      input.municipalityId ?? null,
      json(input.payload),
      input.maxAttempts ?? 3,
      input.runAfter ?? now,
      input.idempotencyKey ?? null,
      now,
      now,
    ],
  );
  return id;
}

/** Atomically claim the next runnable job. */
export function claimJob(workerId: string): JobRow | null {
  return tx(() => {
    const now = nowIso();
    const candidate = one<JobRow>(
      `SELECT * FROM jobs
       WHERE status IN ('queued', 'failed') AND run_after <= ? AND attempts < max_attempts
       ORDER BY run_after ASC, rowid ASC LIMIT 1`,
      [now],
    );
    if (!candidate) return null;
    run(
      "UPDATE jobs SET status = 'running', locked_at = ?, locked_by = ?, attempts = attempts + 1, updated_at = ? WHERE id = ?",
      [now, workerId, now, candidate.id],
    );
    return { ...candidate, status: "running", attempts: candidate.attempts + 1, locked_at: now };
  });
}

export function completeJob(id: string): void {
  run("UPDATE jobs SET status = 'succeeded', completed_at = ?, updated_at = ?, progress = 100 WHERE id = ?", [
    nowIso(),
    nowIso(),
    id,
  ]);
}

export function failJob(id: string, error: string, retryDelayMs = 5000): void {
  const job = one<{ attempts: number; max_attempts: number }>(
    "SELECT attempts, max_attempts FROM jobs WHERE id = ?",
    [id],
  );
  const exhausted = (job?.attempts ?? 1) >= (job?.max_attempts ?? 1);
  run(
    "UPDATE jobs SET status = ?, last_error = ?, run_after = ?, updated_at = ? WHERE id = ?",
    [
      exhausted ? "failed" : "queued",
      error.slice(0, 1000),
      new Date(Date.now() + retryDelayMs).toISOString(),
      nowIso(),
      id,
    ],
  );
}

export function jobStats(): Record<string, number> {
  const rows = all<{ status: string; c: number }>("SELECT status, COUNT(*) AS c FROM jobs GROUP BY status");
  return Object.fromEntries(rows.map((row) => [row.status, row.c]));
}

/* -------------------------------------------------------------------------- */
/* Analytics primitives                                                        */
/* -------------------------------------------------------------------------- */

export function recordAgentExecution(input: {
  municipalityId: string;
  reviewRunId?: string | null;
  agentKey: string;
  status?: string;
  startedAt: string;
  finishedAt: string;
  input?: unknown;
  output?: unknown;
  tokensIn?: number;
  tokensOut?: number;
  costCents?: number;
  error?: string | null;
}): string {
  const id = uid("agx");
  run(
    `INSERT INTO agent_executions (id, municipality_id, review_run_id, agent_key, status, started_at, finished_at,
      input_json, output_json, tokens_in, tokens_out, cost_cents, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.municipalityId,
      input.reviewRunId ?? null,
      input.agentKey,
      input.status ?? "succeeded",
      input.startedAt,
      input.finishedAt,
      json(input.input ?? {}),
      json(input.output ?? {}),
      input.tokensIn ?? 0,
      input.tokensOut ?? 0,
      input.costCents ?? 0,
      input.error ?? null,
    ],
  );
  return id;
}

export function recordAiUsage(input: {
  municipalityId: string;
  permitId?: string | null;
  purpose: string;
  provider: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  costCents: number;
}): void {
  run(
    `INSERT INTO ai_usage (id, municipality_id, permit_id, purpose, provider, model, tokens_in, tokens_out, cost_cents, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      uid("aiu"),
      input.municipalityId,
      input.permitId ?? null,
      input.purpose,
      input.provider,
      input.model,
      input.tokensIn,
      input.tokensOut,
      input.costCents,
      nowIso(),
    ],
  );
}

export function rateLimit(key: string, limit: number, windowMs: number): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  return tx(() => {
    const row = one<{ window_start: number; count: number }>("SELECT window_start, count FROM rate_limits WHERE key = ?", [
      key,
    ]);
    if (!row || row.window_start !== windowStart) {
      run("INSERT OR REPLACE INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)", [key, windowStart]);
      return { allowed: true, remaining: limit - 1 };
    }
    if (row.count >= limit) return { allowed: false, remaining: 0 };
    run("UPDATE rate_limits SET count = count + 1 WHERE key = ?", [key]);
    return { allowed: true, remaining: limit - row.count - 1 };
  });
}
