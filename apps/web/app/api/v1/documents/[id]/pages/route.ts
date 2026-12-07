import { all, one } from "@civiclayer/database";
import { parseJson } from "@civiclayer/database";
import { apiHandler, json } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";

export const runtime = "nodejs";

/** Page geometry and extracted text for the viewer outline and text search. */
export const GET = apiHandler(async (request, { params }) => {
  const session = await apiSession();
  const document = one<{ current_version_id: string | null }>(
    "SELECT current_version_id FROM documents WHERE id = ? AND deleted_at IS NULL",
    [params.id],
  );
  if (!document) return json({ error: { code: "not_found", message: "Document not found." } }, { status: 404 });
  const versionId = new URL(request.url).searchParams.get("version") ?? document.current_version_id;
  if (!versionId) return json({ error: { code: "not_found", message: "Document has no version." } }, { status: 404 });
  const version = one<{ id: string; permit_id: string; processing_status: string; page_count: number | null }>(
    `SELECT v.id, d.permit_id, v.processing_status, v.page_count
     FROM document_versions v JOIN documents d ON d.id = v.document_id
     WHERE d.id = ? AND d.deleted_at IS NULL AND v.id = ?`,
    [params.id, versionId],
  );
  if (!version) return json({ error: { code: "not_found", message: "Document version not found." } }, { status: 404 });
  const permit = loadPermitOrThrow(version.permit_id);
  ensurePermitAccess(session, permit);

  const pages = all<{
    page_no: number;
    width: number;
    height: number;
    rotation: number;
    text: string | null;
    has_text_layer: number;
    text_boxes_json: string | null;
  }>(
    `SELECT page_no, width, height, rotation, text, has_text_layer, text_boxes_json
     FROM document_pages WHERE document_version_id = ? ORDER BY page_no`,
    [version.id],
  );

  return json({
    versionId: version.id,
    processingStatus: version.processing_status,
    pageCount: version.page_count,
    pages: pages.map((page) => ({
      pageNo: page.page_no,
      width: page.width,
      height: page.height,
      rotation: page.rotation,
      hasTextLayer: Boolean(page.has_text_layer),
      text: page.text ?? "",
      boxes: parseJson<unknown[]>(page.text_boxes_json, []),
    })),
  });
});
