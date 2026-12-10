import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { asCategory, documentsForPermit, MAX_UPLOAD_BYTES } from "@/lib/documents";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { storeDocumentVersion } from "@/lib/uploads";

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

  const stored = await storeDocumentVersion({
    permit,
    actorId: session.user.id,
    actorRole: session.role,
    municipalityId: session.municipalityId,
    filename: file.name,
    declaredMime: file.type,
    bytes: new Uint8Array(await file.arrayBuffer()),
    category: asCategory(String(form.get("category") ?? "unknown")),
    documentId: form.get("documentId") ? String(form.get("documentId")) : null,
    name: form.get("name") ? String(form.get("name")) : undefined,
    changeNote: form.get("changeNote") ? String(form.get("changeNote")).slice(0, 500) : null,
  });

  return json({ ok: true, ...stored }, { status: 201 });
});
