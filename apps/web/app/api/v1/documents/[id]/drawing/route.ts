import { all, one, parseJson } from "@civiclayer/database";
import { buildDrawingModel } from "@civiclayer/document-intelligence";
import { apiHandler, json } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";

export const runtime = "nodejs";

interface StoredBox {
  text: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  width?: number;
  height?: number;
}

/**
 * Explicit drawing structure for one document version.
 *
 * This is a read-only projection of stored page text. It does not run a model,
 * write an audit event, scale a drawing, or decide code compliance.
 */
export const GET = apiHandler(async (request, { params }) => {
  const session = await apiSession();
  const document = one<{ current_version_id: string | null }>(
    "SELECT current_version_id FROM documents WHERE id = ? AND deleted_at IS NULL",
    [params.id],
  );
  if (!document) return json({ error: { code: "not_found", message: "Document not found." } }, { status: 404 });

  const versionId = new URL(request.url).searchParams.get("version") ?? document.current_version_id;
  if (!versionId) return json({ error: { code: "not_found", message: "Document has no version." } }, { status: 404 });

  const version = one<{ id: string; permit_id: string }>(
    `SELECT v.id, d.permit_id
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
    text: string | null;
    has_text_layer: number;
    text_boxes_json: string | null;
  }>(
    `SELECT page_no, width, height, text, has_text_layer, text_boxes_json
     FROM document_pages WHERE document_version_id = ? ORDER BY page_no`,
    [version.id],
  );

  const model = buildDrawingModel(
    pages.map((page) => {
      // Only a page with a native text layer is read here. A stale text field
      // without that flag is ignored rather than relabelled as native text.
      const hasTextLayer = Boolean(page.has_text_layer);
      return {
        pageNo: page.page_no,
        width: page.width,
        height: page.height,
        text: hasTextLayer ? page.text ?? "" : "",
        hasTextLayer,
        method: "native_text" as const,
        boxes: hasTextLayer
          ? parseJson<StoredBox[]>(page.text_boxes_json, []).map((box) => ({
              text: box.text,
              x: box.x,
              y: box.y,
              width: box.width ?? box.w ?? 0,
              height: box.height ?? box.h ?? 0,
              method: "native_text" as const,
            }))
          : [],
      };
    }),
    { documentId: params.id, versionId: version.id },
  );

  return json(model);
});
