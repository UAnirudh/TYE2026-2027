import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { all, parseJson } from "@civiclayer/database";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader, TableWrap } from "@civiclayer/ui";
import { requirePermission } from "@/lib/auth";
import { DemoNotice, TableEmptyRow, documentLabel, humanize } from "@/components/admin/shared";

export const metadata: Metadata = { title: "Forms" };
export const dynamic = "force-dynamic";

interface FormField {
  key?: string;
  label?: string;
  type?: string;
  required?: boolean;
  options?: string[];
  unit?: string;
  help?: string;
}

interface FormRow {
  id: string;
  code: string;
  name: string;
  category: string;
  form_schema_json: string;
  required_documents_json: string;
}

export default async function FormsPage() {
  const session = await requirePermission("settings.manage");
  const municipalityId = session.municipalityId ?? "";

  const permitTypes = all<FormRow>(
    `SELECT id, code, name, category, form_schema_json, required_documents_json
     FROM permit_types WHERE municipality_id = ? ORDER BY code ASC`,
    [municipalityId],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Application forms"
        description="The field schema the applicant portal renders for each permit type, and the checklist applied at intake."
        actions={<Badge tone="neutral">{permitTypes.length} schemas</Badge>}
      />

      <DemoNotice />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Schema behaviour</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Forms are data, not hand-built screens: the portal iterates each field and validates required values before
              submission.
            </p>
          </div>
          <ClipboardList className="h-4 w-4 text-ink-subtle" aria-hidden />
        </CardHeader>
        <CardContent>
          <nav aria-label="Jump to a permit type" className="flex flex-wrap gap-1.5">
            {permitTypes.map((type) => (
              <a
                key={type.id}
                href={`#${type.code.toLowerCase()}`}
                className="rounded-full border border-line bg-surface px-2.5 py-1 text-2xs font-medium text-ink-muted transition-colors hover:border-brand/30 hover:text-brand"
              >
                {type.code} · {type.name}
              </a>
            ))}
          </nav>
        </CardContent>
      </Card>

      {permitTypes.map((type) => {
        const fields = parseJson<FormField[]>(type.form_schema_json, []);
        const requiredDocuments = parseJson<string[]>(type.required_documents_json, []);
        return (
          <Card key={type.id} id={type.code.toLowerCase()} className="scroll-mt-24">
            <CardHeader>
              <div>
                <p className="text-2xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
                  {type.category} · {type.code}
                </p>
                <CardTitle className="mt-0.5">{type.name}</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {fields.filter((field) => field.required).length} required fields · {requiredDocuments.length} required
                  documents
                </p>
              </div>
              <Link href={`/staff/knowledge?q=${encodeURIComponent(type.name)}`} className="text-xs text-brand hover:underline">
                Related requirements
              </Link>
            </CardHeader>
            <TableWrap>
              <table className="w-full border-collapse text-left text-[13px]">
                <caption className="sr-only">Fields in the {type.name} application form</caption>
                <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
                  <tr>
                    <th scope="col" className="h-9 px-3 font-medium">Field</th>
                    <th scope="col" className="h-9 px-3 font-medium">Stored key</th>
                    <th scope="col" className="h-9 px-3 font-medium">Input</th>
                    <th scope="col" className="h-9 px-3 font-medium">Required</th>
                    <th scope="col" className="h-9 px-3 font-medium">Guidance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {fields.length === 0 ? (
                    <TableEmptyRow colSpan={5} message="No form fields are configured for this type." />
                  ) : (
                    fields.map((field, index) => (
                      <tr key={field.key ?? index} className="align-top hover:bg-surface-2/50">
                        <td className="px-3 py-2.5 font-medium text-ink">{field.label ?? field.key ?? "Untitled field"}</td>
                        <td className="px-3 py-2.5">
                          <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px] text-ink-muted">
                            {field.key ?? "—"}
                          </code>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-ink-muted">
                          {humanize(field.type)}
                          {field.unit ? <span className="text-ink-subtle"> · {field.unit}</span> : null}
                          {Array.isArray(field.options) && field.options.length > 0 ? (
                            <p className="mt-0.5 text-2xs text-ink-subtle">{field.options.join(", ")}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5">
                          {field.required ? (
                            <Badge tone="brand" size="sm">Required</Badge>
                          ) : (
                            <span className="text-2xs text-ink-subtle">Optional</span>
                          )}
                        </td>
                        <td className="max-w-sm px-3 py-2.5 text-2xs leading-relaxed text-ink-muted">
                          {field.help ?? "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </TableWrap>
            <div className="border-t border-line px-4 py-3">
              <p className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-ink-subtle">Checklist at intake</p>
              <ul className="flex flex-wrap gap-1.5">
                {requiredDocuments.map((document) => (
                  <li key={document}>
                    <Badge tone="outline" size="sm">{documentLabel(document)}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        );
      })}

      {permitTypes.length === 0 ? (
        <Card>
          <CardContent>
            <p className="text-sm text-ink-muted">No permit types are configured, so no forms are available.</p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
