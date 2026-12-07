import { signupSchema } from "@civiclayer/contracts";
import { all, nowIso, one, run, uid } from "@civiclayer/database";
import { appendAuditEvent, notify } from "@civiclayer/database";
import { createOpaqueToken, hashPassword } from "@civiclayer/auth";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson } from "@/lib/api";
import { authenticate, establishSessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  await rateLimitRequest("auth:signup", 5, 60_000);
  const body = await readJson(request, signupSchema);
  const municipalitySlug = body.municipalitySlug || "cedarbrook";
  const municipality = one<{ id: string; org_id: string; name: string }>(
    "SELECT id, org_id, name FROM municipalities WHERE slug = ? AND deleted_at IS NULL",
    [municipalitySlug],
  );
  if (!municipality) {
    throw new ApiError(404, "municipality_not_found", "That municipality is not available for self-service accounts.");
  }
  const existing = one<{ id: string }>("SELECT id FROM users WHERE email = ?", [body.email]);
  if (existing) {
    // Do not reveal whether an account exists beyond the required duplicate check.
    throw new ApiError(409, "email_in_use", "An account already exists for that email address. Try signing in.");
  }
  const now = nowIso();
  const userId = uid("user");
  const token = createOpaqueToken();
  run(
    `INSERT INTO users (id, email, name, password_hash, email_verified_at, is_platform_operator, avatar_color, created_at)
     VALUES (?, ?, ?, ?, NULL, 0, 'neutral', ?)`,
    [userId, body.email, body.name, hashPassword(body.password), now],
  );
  run(
    `INSERT INTO memberships (id, user_id, org_id, municipality_id, role, status, created_at)
     VALUES (?, ?, ?, ?, 'applicant', 'active', ?)`,
    [uid("mem"), userId, municipality.org_id, municipality.id, now],
  );
  run(
    "INSERT INTO applicant_profiles (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)",
    [uid("apr"), userId, now, now],
  );
  run(
    "INSERT INTO email_verifications (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    [uid("evf"), userId, token.hash, new Date(Date.now() + 24 * 3600_000).toISOString(), now],
  );
  notify({
    userId,
    municipalityId: municipality.id,
    kind: "info",
    title: "Verify your email address",
    body: "Confirm your email so we can send you application updates.",
    link: "/portal/dashboard",
  });
  appendAuditEvent({
    municipalityId: municipality.id,
    actorUserId: userId,
    actorRole: "applicant",
    action: "auth.signed_up",
    entityType: "user",
    entityId: userId,
    metadata: { selfService: true },
  });

  const auth = await authenticate(body.email, body.password);
  if ("error" in auth) throw new ApiError(500, "session_failed", "Account created but sign-in failed. Try signing in.");
  await establishSessionCookie(auth.token, auth.expiresAt);

  return json({
    ok: true,
    redirectTo: "/portal/dashboard",
    // Development only: the console email adapter captures the link rather than
    // sending it, so expose it here to make the flow testable locally.
    developmentVerificationUrl:
      process.env.NODE_ENV === "production" ? undefined : `/api/v1/auth/verify-email?token=${token.token}`,
  });
});

export const GET = apiHandler(async () => {
  const municipalities = all<{ slug: string; name: string }>(
    "SELECT slug, name FROM municipalities WHERE deleted_at IS NULL ORDER BY name",
  );
  return json({ municipalities });
});
