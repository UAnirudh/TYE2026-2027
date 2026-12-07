import { createHash } from "node:crypto";
import { all, nowIso, one, run, tx, uid } from "@civiclayer/database";
import { appendAuditEvent, enqueueJob } from "@civiclayer/database";
import { getStorage, newStorageKey, StorageError } from "@civiclayer/integrations";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { asCategory, documentsForPermit, inspectUpload, MAX_UPLOAD_BYTES } from "@/lib/documents";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";

export const runtime = "nodejs";

export const GET = apiHandler(async (request, { params }) => {
  const session = await apiSession();
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit);
  return json({ documents: documentsForPermit(permit.id) });
});

export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await apiSession();
  await rateLimitRequest("documents:upload", 30, 60_000);
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit, true);
  if (session.role === "applicant" && !["DRAFT", "INCOMPLETE", "CORRECTIONS_REQUIRED"].includes(permit.status)) {
    throw new ApiError(409, "uploads_closed", "New document versions are not accepted while the application is in this status.");
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_UPLOAD_BYTES + 64 * 1024) {
    throw new ApiError(413, "file_too_large", "Files must be 20 MB or smaller.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(400, "invalid_upload", "Upload must be multipart form data.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "file_required", "Choose a PDF or image to upload.");
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(413, "file_too_large", "Files must be 20 MB or smaller.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  let inspection;
  try {
    inspection = inspectUpload(file.name, file.type, bytes);
  } catch (error) {
    throw new ApiError(422, "unsupported_file", (error as Error).message);
  }

  const category = asCategory(String(form.get("category") ?? "unknown"));
  const existingDocumentId = form.get("documentId") ? String(form.get("documentId")) : null;
  const changeNote = form.get("changeNote") ? String(form.get("changeNote")).slice(0, 500) : null;

  let documentId = existingDocumentId;
  if (documentId) {
    const existing = one<{ id: string; municipality_id: string; permit_id: string }>(
      "SELECT id, municipality_id, permit_id FROM documents WHERE id = ? AND deleted_at IS NULL",
      [documentId],
    );
    if (!existing || existing.permit_id !== permit.id || existing.municipality_id !== permit.municipality_id) {
      throw new ApiError(404, "document_not_found", "That document does not belong to this application.");
    }
  } else {
    documentId = uid("doc");
  }

  const versionNo = documentId
    ? (one<{ next: number }>("SELECT COALESCE(MAX(version_no), 0) + 1 AS next FROM document_versions WHERE document_id = ?", [
        documentId,
      ])?.next ?? 1)
    : 1;
  const versionId = uid("ver");
  const storageKey = newStorageKey(permit.municipality_id, documentId, versionNo, inspection.extension);
  const checksum = createHash("sha256").update(bytes).digest("hex");
  const now = nowIso();

  try {
    await getStorage().put(storageKey, bytes, inspection.mimeType);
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
            permit.municipality_id,
            permit.id,
            String(form.get("name") ?? file.name).slice(0, 200),
            category,
            versionId,
            session.user.id,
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
          file.name.slice(0, 180),
          inspection.mimeType,
          bytes.byteLength,
          checksum,
          session.user.id,
          now,
          versionNo > 1 ? previous?.id ?? null : null,
          changeNote,
        ],
      );
      run("UPDATE documents SET current_version_id = ?, category = CASE WHEN ? = 'unknown' THEN category ELSE ? END, updated_at = ? WHERE id = ?", [
        versionId,
        category,
        category,
        now,
        documentId,
      ]);
      run("UPDATE permits SET updated_at = ? WHERE id = ?", [now, permit.id]);
    });
  } catch (error) {
    // Do not leave an orphaned object if the database write fails.
    await getStorage().delete(storageKey).catch(() => undefined);
    throw error;
  }

  const jobId = enqueueJob({
    kind: "document.process",
    municipalityId: permit.municipality_id,
    payload: { versionId },
    idempotencyKey: `document:${versionId}`,
  });

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: versionNo === 1 ? "document.uploaded" : "document.version_uploaded",
    entityType: "permit",
    entityId: permit.id,
    metadata: { documentId, versionId, versionNo, filename: file.name, size: bytes.byteLength, category, checksum },
  });

  const documents = all<{ id: string }>("SELECT id FROM documents WHERE permit_id = ? AND deleted_at IS NULL", [permit.id]);

  return json(
    {
      ok: true,
      documentId,
      versionId,
      versionNo,
      jobId,
      processingStatus: "queued",
      documentCount: documents.length,
    },
    { status: 201 },
  );
});
