import { one } from "@civiclayer/database";
import { apiHandler } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { readDocumentBytes } from "@/lib/documents";

export const runtime = "nodejs";

/**
 * Stream an authorised document version. Files are never public: the session,
 * tenant, and record-level check all run before storage is touched.
 */
export const GET = apiHandler(async (request, { params }) => {
  const session = await apiSession();
  const document = one<{ permit_id: string; current_version_id: string | null }>(
    "SELECT permit_id, current_version_id FROM documents WHERE id = ? AND deleted_at IS NULL",
    [params.id],
  );
  if (!document) return new Response("Not found", { status: 404 });
  const requestedVersion = new URL(request.url).searchParams.get("version");
  const versionId = requestedVersion ?? document.current_version_id;
  if (!versionId) return new Response("Not found", { status: 404 });
  const version = one<{
    version_id: string;
    storage_key: string;
    filename: string;
    mime_type: string;
    document_id: string;
    permit_id: string;
    category: string;
  }>(
    `SELECT v.id AS version_id, v.storage_key, v.filename, v.mime_type, d.id AS document_id, d.permit_id, d.category
     FROM document_versions v JOIN documents d ON d.id = v.document_id
     WHERE d.id = ? AND d.deleted_at IS NULL AND v.id = ?`,
    [params.id, versionId],
  );
  if (!version) return new Response("Not found", { status: 404 });
  const permit = loadPermitOrThrow(version.permit_id);
  ensurePermitAccess(session, permit);

  const data = await readDocumentBytes(version.storage_key);
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": version.mime_type,
      "content-disposition": `inline; filename="${version.filename.replace(/["\\]/g, "")}"`,
      "cache-control": "private, no-store",
      "x-document-version-id": version.version_id,
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox; default-src 'none'; object-src 'none'",
    },
  });
});

export const HEAD = apiHandler(async (request, { params }) => {
  const session = await apiSession();
  const version = one<{ permit_id: string }>(
    "SELECT d.permit_id FROM documents d WHERE d.id = ? AND d.deleted_at IS NULL",
    [params.id],
  );
  if (!version) return new Response(null, { status: 404 });
  const permit = loadPermitOrThrow(version.permit_id);
  ensurePermitAccess(session, permit);
  return new Response(null, { status: 200, headers: { "cache-control": "private, no-store" } });
});

export async function OPTIONS() {
  return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
}
