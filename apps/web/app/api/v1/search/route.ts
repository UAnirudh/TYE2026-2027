import { all } from "@civiclayer/database";
import { apiHandler, json, rateLimitRequest } from "@/lib/api";
import { apiSession } from "@/lib/api";

export const runtime = "nodejs";

/**
 * Global search for the command palette. Scoped to the signed-in user: staff see
 * their municipality, applicants see only their own applications.
 */
export const GET = apiHandler(async (request) => {
  const session = await apiSession();
  await rateLimitRequest("search", 120, 60_000);
  const url = new URL(request.url);
  const term = (url.searchParams.get("q") ?? "").trim();
  if (term.length < 2) return json({ permits: [], regulations: [] });

  const like = `%${term.replace(/[%_]/g, (match) => `\\${match}`)}%`;
  const municipalityId = session.municipalityId ?? "";
  const applicantScope = session.role === "applicant" ? "AND p.applicant_user_id = ?" : "";
  const params: (string | number)[] = [municipalityId, like, like, like];
  if (applicantScope) params.push(session.user.id);

  const permits = all<{ id: string; number: string; address: string; status: string }>(
    `SELECT p.id, p.permit_number AS number, pr.address_line1 AS address, p.status
     FROM permits p JOIN properties pr ON pr.id = p.property_id
     WHERE p.municipality_id = ? AND p.deleted_at IS NULL
       AND (p.permit_number LIKE ? ESCAPE '\\' OR pr.address_line1 LIKE ? ESCAPE '\\' OR p.applicant_name LIKE ? ESCAPE '\\')
       ${applicantScope}
     ORDER BY p.updated_at DESC LIMIT 8`,
    params,
  );

  const regulations =
    session.role === "applicant"
      ? []
      : all<{ id: string; title: string; codeRef: string }>(
          `SELECT r.id, r.title, r.code_ref AS codeRef FROM regulations r
           WHERE r.municipality_id = ? AND r.status = 'published'
             AND (r.title LIKE ? ESCAPE '\\' OR r.code_ref LIKE ? ESCAPE '\\')
           ORDER BY r.code_ref LIMIT 5`,
          [municipalityId, like, like],
        );

  return json({ permits, regulations });
});
