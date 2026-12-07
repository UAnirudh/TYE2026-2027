import { z } from "zod";
import { all, count, nowIso, run } from "@civiclayer/database";
import { apiHandler, assertSameOrigin, json, readJson } from "@/lib/api";
import { apiSession } from "@/lib/api";

export const runtime = "nodejs";

export const GET = apiHandler(async (request) => {
  const session = await apiSession();
  const url = new URL(request.url);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? 10)));
  const notifications = all<{
    id: string;
    title: string;
    body: string;
    link: string | null;
    kind: string;
    read_at: string | null;
    created_at: string;
  }>(
    `SELECT id, title, body, link, kind, read_at, created_at FROM notifications
     WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
    [session.user.id, limit],
  );
  const unread = count("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL", [session.user.id]);
  return json({ notifications, unread });
});

const markSchema = z.object({ id: z.string().min(1).optional(), all: z.boolean().optional() });

export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  const session = await apiSession();
  const body = await readJson(request, markSchema);
  if (body.all) {
    run("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", [nowIso(), session.user.id]);
  } else if (body.id) {
    run("UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?", [nowIso(), body.id, session.user.id]);
  }
  return json({ ok: true });
});
