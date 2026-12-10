import { all, json, nowIso, one, run, tx, uid } from "@civiclayer/database";
import type { DocumentCategory } from "@civiclayer/contracts";
import { getStorage } from "@civiclayer/integrations";
import { classifyDocument } from "./classify";
import { allSheetsNumbered, extractFields } from "./fields";
import { extractPdf } from "./pdf/extract";
import { normalizeBoxes } from "./pdf/evidence";

export interface ProcessedDocument {
  versionId: string;
  documentId: string;
  category: DocumentCategory;
  pageCount: number;
  usedOcr: boolean;
  hasTextLayer: boolean;
  fields: number;
  warnings: string[];
}

export function validateFileSignature(buffer: Buffer, mime: string): { ok: boolean; reason?: string } {
  if (mime === "application/pdf") {
    const header = buffer.subarray(0, 5).toString("latin1");
    if (header !== "%PDF-") return { ok: false, reason: "File content does not match the PDF signature." };
    return { ok: true };
  }
  if (mime === "image/png") {
    const signature = buffer.subarray(0, 8);
    if (!signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      return { ok: false, reason: "File content does not match the PNG signature." };
    }
    return { ok: true };
  }
  if (mime === "image/jpeg") {
    if (buffer[0] !== 0xff || buffer[1] !== 0xd8) {
      return { ok: false, reason: "File content does not match the JPEG signature." };
    }
    return { ok: true };
  }
  return { ok: false, reason: "Unsupported file type." };
}

interface VersionRow {
  id: string;
  document_id: string;
  storage_key: string;
  filename: string;
  mime_type: string;
  municipality_id: string;
  permit_id: string;
  category: string;
  document_name: string;
}

/**
 * Process one document version: extract text and coordinates, classify the
 * document, extract structured fields, and persist page records.
 *
 * Processing is idempotent for a version: re-running replaces its pages and
 * extracted fields rather than duplicating them.
 */
export async function processDocumentVersion(versionId: string): Promise<ProcessedDocument> {
  const version = one<VersionRow>(
    `SELECT v.id, v.document_id, v.storage_key, v.filename, v.mime_type,
            d.municipality_id, d.permit_id, d.category, d.name AS document_name
     FROM document_versions v JOIN documents d ON d.id = v.document_id
     WHERE v.id = ?`,
    [versionId],
  );
  if (!version) throw new Error(`Document version ${versionId} not found.`);

  run("UPDATE document_versions SET processing_status = 'processing', extraction_error = NULL WHERE id = ?", [versionId]);

  try {
    const storage = getStorage();
    const file = await storage.get(version.storage_key);
    const signature = validateFileSignature(file.data, version.mime_type);
    if (!signature.ok) throw new Error(signature.reason ?? "Invalid file.");

    const warnings: string[] = [];
    let pages: ReturnType<typeof extractPdf>["pages"] = [];
    let usedOcr = false;

    if (version.mime_type === "application/pdf") {
      const extraction = extractPdf(file.data);
      pages = extraction.pages;
      warnings.push(...extraction.warnings);
      if (pages.length === 0) {
        // A PDF with no extractable page is not a usable record. Marking it ready
        // would let a checklist accept a document no reviewer can open.
        throw new Error("No pages could be extracted from this PDF. Upload a readable file.");
      }
      if (pages.some((page) => !page.hasTextLayer)) {
        warnings.push("One or more pages have no text layer; OCR is not enabled in this environment.");
      }
    } else {
      warnings.push(
        "Image documents are stored and shown to reviewers, but automatic text extraction requires OCR, which is not enabled.",
      );
    }

    const classification = classifyDocument({
      filename: version.filename,
      pageTexts: pages.map((page) => page.text),
      pageCount: pages.length,
    });

    const fields = extractFields(pages);
    const sheetsNumbered = allSheetsNumbered(pages);

    tx(() => {
      run("DELETE FROM document_pages WHERE document_version_id = ?", [versionId]);
      for (const page of pages) {
        run(
          `INSERT INTO document_pages (id, document_version_id, page_no, width, height, rotation, text, has_text_layer, text_boxes_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            uid("pg"),
            versionId,
            page.pageNo,
            page.width,
            page.height,
            page.rotation,
            page.text,
            page.hasTextLayer ? 1 : 0,
            json(
              normalizeBoxes(page).map((box) => ({
                text: box.text,
                x: box.x,
                y: box.y,
                w: box.width,
                h: box.height,
              })),
            ),
          ],
        );
      }

      run("DELETE FROM extracted_fields WHERE document_version_id = ?", [versionId]);
      for (const field of fields) {
        run(
          `INSERT INTO extracted_fields (id, municipality_id, permit_id, document_version_id, page_no, field_key, label,
            raw_value, normalized_value, unit, method, evidence_excerpt, bbox_json, verification_status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            uid("fld"),
            version.municipality_id,
            version.permit_id,
            versionId,
            field.pageNo,
            field.fieldKey,
            field.label,
            field.rawValue,
            field.normalizedValue,
            field.unit,
            field.method,
            field.excerpt,
            field.bbox ? json(field.bbox) : null,
            field.bbox ? "verified" : "partially_verified",
            nowIso(),
          ],
        );
      }

      run(
        `UPDATE document_versions SET processing_status = 'ready', page_count = ?, used_ocr = ?,
           extraction_error = NULL WHERE id = ?`,
        [pages.length, usedOcr ? 1 : 0, versionId],
      );

      if (classification.category !== "unknown") {
        run("UPDATE documents SET category = ?, updated_at = ? WHERE id = ?", [
          classification.category,
          nowIso(),
          version.document_id,
        ]);
      }

      run(
        `INSERT INTO document_annotations (id, document_version_id, page_no, x, y, width, height, kind, color, label, note, created_by, created_at)
         VALUES (?, ?, 1, 0.02, 0.02, 0.3, 0.04, 'system', 'info', ?, ?, 'system', ?)`,
        [
          uid("ann"),
          versionId,
          `Automatically classified: ${classification.category.replace(/_/g, " ")} (${classification.confidence})`,
          `Sheet numbering: ${sheetsNumbered ? "present" : "missing"}. ${warnings.join(" ") || "No extraction warnings."}`,
          nowIso(),
        ],
      );
    });

    return {
      versionId,
      documentId: version.document_id,
      category: classification.category,
      pageCount: pages.length,
      usedOcr,
      hasTextLayer: pages.some((page) => page.hasTextLayer),
      fields: fields.length,
      warnings,
    };
  } catch (error) {
    const message = (error as Error).message;
    run("UPDATE document_versions SET processing_status = 'failed', extraction_error = ? WHERE id = ?", [
      message.slice(0, 900),
      versionId,
    ]);
    throw error;
  }
}

/** Page rows for a document version, used by the review pipeline. */
export function loadPages(versionIds: string[]): {
  versionId: string;
  pageNo: number;
  text: string;
  width: number;
  height: number;
  boxes: { text: string; x: number; y: number; w: number; h: number }[];
  hasTextLayer: boolean;
}[] {
  if (versionIds.length === 0) return [];
  const placeholders = versionIds.map(() => "?").join(",");
  const rows = all<{
    document_version_id: string;
    page_no: number;
    text: string | null;
    width: number;
    height: number;
    text_boxes_json: string | null;
    has_text_layer: number;
  }>(
    `SELECT document_version_id, page_no, text, width, height, text_boxes_json, has_text_layer
     FROM document_pages WHERE document_version_id IN (${placeholders}) ORDER BY page_no`,
    versionIds,
  );
  return rows.map((row) => ({
    versionId: row.document_version_id,
    pageNo: row.page_no,
    text: row.text ?? "",
    width: row.width,
    height: row.height,
    boxes: JSON.parse(row.text_boxes_json ?? "[]") as { text: string; x: number; y: number; w: number; h: number }[],
    hasTextLayer: Boolean(row.has_text_layer),
  }));
}
