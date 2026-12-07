import { z } from "zod";
import { nowIso, one, run, uid } from "@civiclayer/database";
import { createOpaqueToken, hashPassword, hashToken } from "@civiclayer/auth";
import { getEmailAdapter } from "@civiclayer/integrations";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson } from "@/lib/api";

export const runtime = "nodejs";

const requestSchema = z.object({ email: z.string().email() });
const resetSchema = z.object({ token: z.string().min(20), password: z.string().min(10).max(200) });

/** Request a reset link. Always returns 200 to avoid account enumeration. */
export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  await rateLimitRequest("auth:reset", 5, 60_000);
  const body = await readJson(request, requestSchema);
  const user = one<{ id: string; email: string; name: string }>("SELECT id, email, name FROM users WHERE email = ?", [
    body.email.toLowerCase(),
  ]);
  if (user) {
    const token = createOpaqueToken();
    run(
      "INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
      [uid("prs"), user.id, token.hash, new Date(Date.now() + 3600_000).toISOString(), nowIso()],
    );
    await getEmailAdapter().send({
      to: user.email,
      subject: "Reset your CivicLayer password",
      text: `Hello ${user.name},\n\nUse this link within one hour to reset your password:\n/app/reset-password?token=${token.token}\n\nIf you did not request this, ignore this message.`,
    });
    return json({
      ok: true,
      message: "If that address has an account, a reset link has been queued.",
      developmentResetToken: process.env.NODE_ENV === "production" ? undefined : token.token,
    });
  }
  return json({ ok: true, message: "If that address has an account, a reset link has been queued." });
});

/** Consume a reset token. */
export const PUT = apiHandler(async (request) => {
  await assertSameOrigin();
  await rateLimitRequest("auth:reset:consume", 10, 60_000);
  const body = await readJson(request, resetSchema);
  const record = one<{ id: string; user_id: string; expires_at: string; used_at: string | null }>(
    "SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?",
    [hashToken(body.token)],
  );
  if (!record || record.used_at || record.expires_at < nowIso()) {
    throw new ApiError(400, "invalid_token", "This reset link is invalid or has expired.");
  }
  run("UPDATE password_resets SET used_at = ? WHERE id = ?", [nowIso(), record.id]);
  run("UPDATE users SET password_hash = ? WHERE id = ?", [hashPassword(body.password), record.user_id]);
  run("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL", [nowIso(), record.user_id]);
  return json({ ok: true, message: "Password updated. Sign in with your new password." });
});
