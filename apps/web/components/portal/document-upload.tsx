"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, UploadCloud } from "lucide-react";
import { Badge, Button, Field, Input, Select, cn } from "@civiclayer/ui";
import { DOCUMENT_CATEGORY_LABELS, type DocumentCategory } from "@civiclayer/contracts";

const UPLOAD_CATEGORIES: DocumentCategory[] = [
  "site_plan",
  "floor_plan",
  "elevation",
  "building_section",
  "structural_drawing",
  "engineering_report",
  "energy_documentation",
  "supporting_documentation",
];

export function DocumentUpload({ permitId, compact = false }: { permitId: string; compact?: boolean }) {
  const router = useRouter();
  const [file, setFile] = React.useState<File | null>(null);
  const [category, setCategory] = React.useState<string>("other");
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Choose a file first.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("category", category);
      body.set("name", name.trim() || file.name);
      const response = await fetch(`/api/v1/permits/${permitId}/documents`, { method: "POST", body });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The file could not be uploaded.");
        return;
      }
      setFile(null);
      setName("");
      setMessage("Uploaded. Extraction may take a few seconds.");
      router.refresh();
    } catch {
      setError("The upload failed. Try a smaller PDF or image.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={cn("space-y-2", compact ? "" : "rounded-card border border-line bg-surface p-3")}>
      {!compact ? <p className="text-xs font-semibold text-ink">Add a document</p> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Document type" htmlFor="upload-category" required>
          <Select id="upload-category" value={category} onChange={(event) => setCategory(event.target.value)}>
            {UPLOAD_CATEGORIES.map((value) => (
              <option key={value} value={value}>{DOCUMENT_CATEGORY_LABELS[value]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Document name" htmlFor="upload-name" hint="Optional; defaults to the filename.">
          <Input id="upload-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Revised floor plan" />
        </Field>
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-2 rounded border border-dashed border-line-strong px-3 py-2 text-xs text-ink-muted hover:border-brand/50 hover:bg-brand-soft/30">
        <span className="flex min-w-0 items-center gap-2">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <UploadCloud className="h-4 w-4" aria-hidden />}
          <span className="truncate">{file ? file.name : "Choose a PDF, PNG, or JPEG (max 25 MB)"}</span>
        </span>
        <Badge tone="neutral" size="sm">Browse</Badge>
        <input
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          className="sr-only"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setError(null);
          }}
          aria-label="Choose file to upload"
        />
      </label>
      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
      {message ? <p role="status" className="text-xs text-success">{message}</p> : null}
      <Button type="submit" size="sm" variant="primary" loading={busy} disabled={!file}>
        Upload document
      </Button>
    </form>
  );
}
