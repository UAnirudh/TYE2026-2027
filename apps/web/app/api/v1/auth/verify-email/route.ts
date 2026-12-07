import { hashToken } from "@civiclayer/auth";
import { nowIso, one, run } from "@civiclayer/database";
import { apiHandler, json } from "@/lib/api";

export const runtime = "nodejs";

export const GET = apiHandler(async (request) => {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  if (!token) return json({ ok: false, message: "Verification token missing." }, { status: 400 });
  const record = one<{ id: string; user_id: string; expires_at: string; used_at: string | null }>(
    "SELECT id, user_id, expires_at, used_at FROM email_verifications WHERE token_hash = ?",
    [hashToken(token)],
  );
  if (!record || record.used_at || record.expires_at < nowIso()) {
    return json({ ok: false, message: "This verification link is invalid or has expired." }, { status: 400 });
  }
  run("UPDATE email_verifications SET used_at = ? WHERE id = ?", [nowIso(), record.id]);
  run("UPDATE users SET email_verified_at = ? WHERE id = ?", [nowIso(), record.user_id]);
  return json({ ok: true, message: "Email verified. You can close this tab." });
});
