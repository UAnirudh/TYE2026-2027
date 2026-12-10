import "server-only";
import { createHash } from "node:crypto";
import type { DocumentCategory } from "@civiclayer/contracts";
import { all, nowIso, one, run, tx, uid } from "@civiclayer/database";
import { appendAuditEvent, enqueueJob } from "@civiclayer/database";
import { getStorage, newStorageKey, StorageError } from "@civiclayer/integrations";
import { ApiError } from "./api";
import { inspectUpload, MAX_UPLOAD_BYTES } from "./documents";
import type { PermitAccess } from "./permits";

/**
 * Store one uploaded document version.
 *
 * This is the single ingestion path for the API route and the municipal
 * simulation. The bytes decide the file type, the version chain is immutable,
 * and an object-storage failure never leaves a database row behind.
 */
export interface StoreDocumentVersionInput {
  permit: PermitAccess;
  actorId: string;
  municipalityId: string | null;
  filename: string;
  declaredMime: string;
  bytes: Uint8Array;
  category: DocumentCategory;
  /** Existing document to version. Omit to create a new document. */
  documentId?: string | null;
  name?: string;
  changeNote?: string | null;
  /** Overrides the request-actor role recorded in the audit event. */
  actorRole?: string;
}

export interface StoredDocumentVersion {
  documentId: string;
  versionId: string;
  versionNo: number;
  jobId: string | null;
  processingStatus: "queued";
  documentCount: number;
}

export async function storeDocumentVersion(input: StoreDocumentVersionInput): Promise<StoredDocumentVersion> {
  if (!input.municipalityId || input.permit.municipality_id !== input.municipalityId) {
    throw new ApiError(404, "permit_not_found", "That application does not exist.");
  }
  if (input.bytes.byteLength === 0) throw new ApiError(422, "unsupported_file", "The uploaded file is empty.");
  if (input.bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new ApiError(413, "file_too_large", "Files must be 20 MB or smaller.");
  }

  let inspection;
  try {
    inspection = inspectUpload(input.filename, input.declaredMime, input.bytes);
  } catch (error) {
    throw new ApiError(422, "unsupported_file", (error as Error).message);
  }

  let documentId = input.documentId ?? null;
  if (documentId) {
    const existing = one<{ id: string; municipality_id: string; permit_id: string }>(
      "SELECT id, municipality_id, permit_id FROM documents WHERE id = ? AND deleted_at IS NULL",
      [documentId],
    );
    if (!existing || existing.permit_id !== input.permit.id || existing.municipality_id !== input.permit.municipality_id) {
      throw new ApiError(404, "document_not_found", "That document does not belong to this application.");
    }
  } else {
    documentId = uid("doc");
  }

  const versionNo =
    (one<{ next: number }>("SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_versions WHERE document_id = ?", [
      documentId,
    ])?.next ?? 1);
  const versionId = uid("ver");
  const storageKey = newStorageKey(input.permit.municipality_id, documentId, versionNo, inspection.extension);
  const checksum = createHash("sha256").update(input.bytes).digest("hex");
  const now = nowIso();

  try {
    await getStorage().put(storageKey, input.bytes, inspection.mimeType);
  } catch (error) {
    const message = error instanceof StorageError ? error.message : "File storage is unavailable.";
    throw new ApiError(503, "storage_unavailable", message);
  }

  try {
    tx(() => {
      if (versionNo === 1) {
        run(
          `INSERT INTO documents (id, municipality_id, permit_id, name, category, current_version_id, status, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
          [
            documentId,
            input.permit.municipality_id,
            input.permit.id,
            (input.name ?? input.filename).slice(0, 200),
            input.category,
            versionId,
            input.actorId,
            now,
            now,
          ],
        );
      }
      const previous = one<{ id: string }>("SELECT current_version_id AS id FROM documents WHERE id = ?", [documentId]);
      run(
        `INSERT INTO document_versions (id, document_id, version_no, storage_key, filename, mime_type, size_bytes, checksum_sha256,
          uploaded_by, uploaded_at, processing_status, page_count, used_ocr, supersedes_version_id, change_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', NULL, 0, ?, ?)`,
        [
          versionId,
          documentId,
          versionNo,
          storageKey,
          input.filename.slice(0, 180),
          inspection.mimeType,
          input.bytes.byteLength,
          checksum,
          input.actorId,
          now,
          versionNo > 1 ? previous?.id ?? null : null,
          input.changeNote ?? null,
        ],
      );
      run(
        "UPDATE documents SET current_version_id = ?, category = CASE WHEN ? = 'unknown' THEN category ELSE ? END, updated_at = ? WHERE id = ?",
        [versionId, input.category, input.category, now, documentId],
      );
      run("UPDATE permits SET updated_at = ? WHERE id = ?", [now, input.permit.id]);
    });
  } catch (error) {
    await getStorage().delete(storageKey).catch(() => undefined);
    throw error;
  }

  const jobId = enqueueJob({
    kind: "document.process",
    municipalityId: input.permit.municipality_id,
    payload: { versionId },
    idempotencyKey: `document:${versionId}`,
  });

  appendAuditEvent({
    municipalityId: input.permit.municipality_id,
    actorUserId: input.actorId,
    actorRole: input.actorRole ?? null,
    action: versionNo === 1 ? "document.uploaded" : "document.version_uploaded",
    entityType: "permit",
    entityId: input.permit.id,
    metadata: {
      documentId,
      versionId,
      versionNo,
      filename: input.filename,
      size: input.bytes.byteLength,
      category: input.category,
      checksum,
    },
  });

  const documentCount = all<{ id: string }>("SELECT id FROM documents WHERE permit_id = ? AND deleted_at IS NULL", [
    input.permit.id,
  ]).length;

  return {
    documentId,
    versionId,
    versionNo,
    jobId,
    processingStatus: "queued",
    documentCount,
  };
}
