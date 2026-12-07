import { apiHandler, assertSameOrigin, json } from "@/lib/api";
import { revokeCurrentSession } from "@/lib/auth";

export const runtime = "nodejs";

export const POST = apiHandler(async () => {
  await assertSameOrigin();
  await revokeCurrentSession();
  return json({ ok: true });
});
