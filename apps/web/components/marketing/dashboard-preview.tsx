import { AlertTriangle, ArrowRight, CheckCircle2, Clock3, FileText, Sparkles } from "lucide-react";
import { SeverityBadge, StatusBadge, Table, TableWrap, TBody, TD, TH, THead, TR } from "@civiclayer/ui";

/**
 * A static, honest representation of the staff workspace. It is built from the
 * real design system, but the numbers are fixed demo values and the whole block
 * is labelled as illustrative. Nothing here queries the database.
 */

const ROWS = [
  {
    number: "BLD-2026-0114",
    address: "418 Alder St",
    type: "New single-family residence",
    status: "DEPARTMENT_REVIEW",
    reviewer: "Priya Raman",
    findings: 2,
    age: "9d",
  },
  {
    number: "BLD-2026-0108",
    address: "27 Juniper Way",
    type: "Accessory dwelling unit",
    status: "CORRECTIONS_REQUIRED",
    reviewer: "Marcus Lee",
    findings: 3,
    age: "16d",
  },
  {
    number: "BLD-2026-0101",
    address: "902 Cedar Ave",
    type: "Deck / accessory structure",
    status: "INTAKE_REVIEW",
    reviewer: "Unassigned",
    findings: 0,
    age: "4d",
  },
  {
    number: "BLD-2026-0087",
    address: "1550 Fir Ridge Rd",
    type: "Commercial tenant improvement",
    status: "FINAL_REVIEW",
    reviewer: "Dana Whitfield",
    findings: 1,
    age: "22d",
  },
];

const BARS = [44, 58, 51, 66, 72, 61, 78, 69, 84, 76, 88, 81];

export function DashboardPreview() {
  return (
    <figure className="rounded-card border border-line bg-surface shadow-pop">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand text-white">
            <FileText className="h-3 w-3" aria-hidden />
          </span>
          <div>
            <p className="text-[13px] font-semibold leading-tight text-ink">Cedarbrook · Permitting workspace</p>
            <p className="text-2xs text-ink-subtle">December 2026 · fictional demonstration municipality</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-warning/20 bg-warning-soft px-2 py-0.5 text-2xs font-medium text-warning">
          Illustrative interface — demonstration data
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 border-b border-line bg-surface-2/50 p-3 lg:grid-cols-4">
        {[
          { label: "Open permits", value: "42", note: "7 overdue" },
          { label: "Awaiting first review", value: "11", note: "4 unassigned" },
          { label: "Median processing", value: "18.4d", note: "−2.1d vs prior" },
          { label: "Pending AI findings", value: "19", note: "4 critical" },
        ].map((metric) => (
          <div key={metric.label} className="rounded-md border border-line bg-surface px-3 py-2.5">
            <p className="text-2xs text-ink-subtle">{metric.label}</p>
            <p className="mt-1 text-xl font-semibold tracking-[-0.02em] text-ink tnum">{metric.value}</p>
            <p className="text-2xs text-ink-subtle">{metric.note}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 p-3 lg:grid-cols-[1.6fr_1fr]">
        <div className="rounded-md border border-line">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <p className="text-xs font-semibold text-ink">Priority work queue</p>
            <span className="text-2xs text-ink-subtle">Overdue first</span>
          </div>
          <TableWrap>
            <Table>
              <THead>
                <TR>
                  <TH>Permit</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Findings</TH>
                  <TH className="text-right">Age</TH>
                </TR>
              </THead>
              <TBody>
                {ROWS.map((row) => (
                  <TR key={row.number}>
                    <TD>
                      <p className="font-medium text-ink">{row.number}</p>
                      <p className="text-2xs text-ink-subtle">{row.address} · {row.type}</p>
                    </TD>
                    <TD><StatusBadge status={row.status} /></TD>
                    <TD className="text-right text-xs">
                      {row.findings > 0 ? (
                        <span className="inline-flex items-center gap-1 text-warning">
                          <AlertTriangle className="h-3 w-3" aria-hidden /> {row.findings}
                        </span>
                      ) : (
                        <span className="text-ink-subtle">0</span>
                      )}
                    </TD>
                    <TD className="text-right text-xs tabular-nums text-ink-muted">{row.age}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </div>

        <div className="space-y-3">
          <div className="rounded-md border border-line p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-ink">Submissions</p>
              <span className="text-2xs text-ink-subtle">Last 12 weeks</span>
            </div>
            <div className="mt-3 flex h-20 items-end gap-1.5" aria-hidden>
              {BARS.map((value, index) => (
                <span
                  key={index}
                  className="flex-1 rounded-sm bg-brand/80"
                  style={{ height: `${value}%` }}
                />
              ))}
            </div>
            <p className="mt-2 text-2xs text-ink-subtle">Decisions tracked separately from submissions.</p>
          </div>

          <div className="rounded-md border border-line p-3">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden />
              <p className="text-xs font-semibold text-ink">Review attention</p>
            </div>
            <div className="mt-2 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-2xs font-medium text-ink">Rear setback below standard</p>
                  <p className="text-2xs text-ink-subtle">CDC 12.14.030 · page 2 · 3 confirmed</p>
                </div>
                <SeverityBadge severity="high" />
              </div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-2xs font-medium text-ink">Energy code edition</p>
                  <p className="text-2xs text-ink-subtle">CEC 4.2.1 · page 5 · pending</p>
                </div>
                <SeverityBadge severity="medium" />
              </div>
              <p className="flex items-center gap-1 border-t border-line pt-2 text-2xs text-success">
                <CheckCircle2 className="h-3 w-3" aria-hidden /> Every finding needs a human disposition
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md bg-surface-2 px-3 py-2 text-2xs text-ink-muted">
            <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" aria-hidden /> Target review</span>
            <span className="font-medium text-ink">18 Dec · 11:00</span>
          </div>
        </div>
      </div>

      <figcaption className="border-t border-line px-4 py-2.5 text-2xs text-ink-subtle">
        A static preview of the staff workspace. The working demonstration at{" "}
        <a href="/staff/dashboard" className="text-brand hover:underline">/staff/dashboard</a> computes every metric from
        seeded records, not from these fixed values.
      </figcaption>
    </figure>
  );
}

export function FindingPreview() {
  return (
    <div className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">AI recommendation · pending review</p>
          <h3 className="mt-1 text-sm font-semibold text-ink">North side setback is 4.0 ft; 5 ft required</h3>
        </div>
        <SeverityBadge severity="high" />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-2xs">
        <div className="rounded-md bg-surface-2 px-2.5 py-2">
          <dt className="text-ink-subtle">Stated</dt>
          <dd className="mt-0.5 font-medium text-ink tnum">4.0 ft</dd>
        </div>
        <div className="rounded-md bg-surface-2 px-2.5 py-2">
          <dt className="text-ink-subtle">Required</dt>
          <dd className="mt-0.5 font-medium text-ink tnum">5.0 ft</dd>
        </div>
      </dl>

      <div className="mt-3 rounded-md border border-line">
        <div className="flex items-center justify-between border-b border-line bg-surface-2/60 px-2.5 py-1.5 text-2xs text-ink-subtle">
          <span>Site plan · page 2</span>
          <span>Evidence region</span>
        </div>
        <div className="relative h-24 overflow-hidden bg-surface-2">
          <div className="hairline-grid absolute inset-0 opacity-50" aria-hidden />
          <div className="absolute inset-x-4 bottom-5 h-px bg-ink/50" aria-hidden />
          <div className="absolute left-5 top-4 h-10 w-24 border border-ink/40 bg-white/70" aria-hidden />
          <div className="absolute left-[104px] top-3 h-14 w-16 border-2 border-brand bg-brand/10" aria-hidden>
            <span className="absolute -top-4 left-0 rounded bg-brand px-1 text-[9px] font-medium text-white">4.0′</span>
          </div>
          <div className="absolute bottom-2 right-4 rounded bg-surface/90 px-1.5 py-0.5 text-[9px] text-ink-muted">
            Not to scale · synthetic drawing
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-md border-l-2 border-brand bg-brand-soft/50 px-3 py-2">
        <p className="text-2xs font-medium text-brand">CDC 12.14.030 — Side setback</p>
        <p className="mt-0.5 text-2xs leading-relaxed text-ink-muted">
          “Detached accessory structures shall maintain a minimum side setback of five feet.”
        </p>
      </div>

      <p className="mt-2 text-2xs text-ink-subtle">
        Extracted from the dimensioned site plan. A reviewer confirms, edits, or dismisses this recommendation.
      </p>
    </div>
  );
}
