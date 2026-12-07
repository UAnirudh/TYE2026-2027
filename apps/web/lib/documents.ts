import "server-only";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@civiclayer/contracts";
import { all, one } from "@civiclayer/database";
import { getStorage } from "@civiclayer/integrations";

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export interface UploadInspection {
  extension: "pdf" | "png" | "jpg";
  mimeType: string;
  category: DocumentCategory;
}

const SIGNATURES: { mime: string; extension: UploadInspection["extension"]; test: (bytes: Uint8Array) => boolean }[] = [
  {
    mime: "application/pdf",
    extension: "pdf",
    test: (bytes) =>
      bytes.length > 4 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46, // %PDF
  },
  {
    mime: "image/png",
    extension: "png",
    test: (bytes) =>
      bytes.length > 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47,
  },
  { mime: "image/jpeg", extension: "jpg", test: (bytes) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
];

/**
 * Validate an upload by extension, declared MIME type, and magic bytes.
 * The bytes decide the type, not the filename or the browser's claim.
 */
export function inspectUpload(filename: string, declaredMime: string, bytes: Uint8Array): UploadInspection {
  const cleanName = filename.replace(/[\u0000-\u001f]/g, "").replace(/[\\/]/g, "_").slice(0, 180);
  const extension = cleanName.split(".").pop()?.toLowerCase();
  if (!extension || !["pdf", "png", "jpg", "jpeg"].includes(extension)) {
    throw new Error("Only PDF, PNG, and JPEG files can be uploaded.");
  }
  if (bytes.byteLength === 0) throw new Error("The uploaded file is empty.");
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new Error("Files must be 20 MB or smaller.");
  const signature = SIGNATURES.find((candidate) => candidate.test(bytes));
  if (!signature) {
    throw new Error("The file contents do not match a supported PDF or image format.");
  }
  if (declaredMime && !["application/octet-stream", "application/pdf", "image/png", "image/jpeg"].includes(declaredMime)) {
    throw new Error("The declared content type is not accepted.");
  }
  return { extension: signature.extension, mimeType: signature.mime, category: "unknown" };
}

export function asCategory(value: string | null | undefined): DocumentCategory {
  return DOCUMENT_CATEGORIES.includes(value as DocumentCategory) ? (value as DocumentCategory) : "unknown";
}

export function documentsForPermit(permitId: string) {
  return all<{
    id: string;
    name: string;
    category: string;
    status: string;
    current_version_id: string | null;
    filename: string | null;
    version_no: number | null;
    processing_status: string | null;
    page_count: number | null;
    used_ocr: number | null;
    extraction_error: string | null;
    uploaded_at: string | null;
    size_bytes: number | null;
    version_count: number;
  }>(
    `SELECT d.id, d.name, d.category, d.status, d.current_version_id, v.filename, v.version_no, v.processing_status,
            v.page_count, v.used_ocr, v.extraction_error, v.uploaded_at, v.size_bytes,
            (SELECT COUNT(*) FROM document_versions vv WHERE vv.document_id = d.id) AS version_count
     FROM documents d LEFT JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL
     ORDER BY d.created_at ASC`,
    [permitId],
  );
}

export async function readDocumentBytes(storageKey: string): Promise<Buffer> {
  const stored = await getStorage().get(storageKey);
  return stored.data;
}

export function documentById(documentId: string) {
  return one<{
    id: string;
    municipality_id: string;
    permit_id: string;
    name: string;
    category: string;
    current_version_id: string | null;
  }>("SELECT id, municipality_id, permit_id, name, category, current_version_id FROM documents WHERE id = ? AND deleted_at IS NULL", [
    documentId,
  ]);
}
