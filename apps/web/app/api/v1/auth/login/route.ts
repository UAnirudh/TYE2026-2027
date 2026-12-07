import { isSafeInternalPath, loginSchema } from "@civiclayer/contracts";
import { homeRouteForRole } from "@civiclayer/contracts";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson } from "@/lib/api";
import { authenticate, establishSessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  await rateLimitRequest("auth:login", 10, 60_000);
  const body = await readJson(request, loginSchema);
  const result = await authenticate(body.email, body.password);
  if ("error" in result) {
    throw new ApiError(401, "invalid_credentials", result.error);
  }
  await establishSessionCookie(result.token, result.expiresAt);
  const requested = isSafeInternalPath(body.redirectTo) ? body.redirectTo : null;
  return json({
    ok: true,
    redirectTo: requested ?? homeRouteForRole(result.session.role),
    user: { name: result.session.user.name, role: result.session.role },
  });
});
