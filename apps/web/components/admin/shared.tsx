import * as React from "react";
import { AlertTriangle, Info } from "lucide-react";
import { Badge, cn } from "@civiclayer/ui";

/** Trimmed, human-readable labels for stored enum values. */
export function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  const words = value.replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function documentLabel(category: string): string {
  const labels: Record<string, string> = {
    site_plan: "Site plan",
    floor_plan: "Floor plan",
    elevation: "Elevation",
    building_section: "Building section",
    structural_drawing: "Structural drawing",
    application_form: "Application form",
    engineering_report: "Engineering report",
    energy_documentation: "Energy documentation",
    supporting_documentation: "Supporting documentation",
    unknown: "Unclassified",
  };
  return labels[category] ?? humanize(category);
}

export function authorityLabel(level: string): string {
  const labels: Record<string, string> = {
    code: "Adopted code",
    municipal_code: "Municipal code",
    state_code: "State code",
    administrative_rule: "Administrative rule",
    guidance: "Guidance",
    policy: "Internal policy",
  };
  return labels[level] ?? humanize(level);
}

export function authorityTone(level: string): "brand" | "info" | "neutral" | "warning" {
  if (level === "code" || level === "municipal_code" || level === "state_code") return "brand";
  if (level === "administrative_rule") return "info";
  if (level === "guidance") return "warning";
  return "neutral";
}

export function AuthorityBadge({ level }: { level: string }) {
  return (
    <Badge tone={authorityTone(level)} size="sm">
      {authorityLabel(level)}
    </Badge>
  );
}

export function regulationStatusTone(status: string): "success" | "warning" | "neutral" {
  if (status === "approved" || status === "published") return "success";
  if (status === "draft") return "warning";
  return "neutral";
}

export function IntegrationStatus({ status }: { status: string }) {
  const map: Record<string, { tone: "success" | "warning" | "danger" | "neutral" | "info"; label: string }> = {
    available: { tone: "success", label: "Available" },
    available_unverified: { tone: "warning", label: "Implemented · not verified" },
    not_implemented: { tone: "danger", label: "Interface only" },
    not_configured: { tone: "neutral", label: "Not configured" },
    connected: { tone: "success", label: "Connected" },
    completed: { tone: "success", label: "Completed" },
    running: { tone: "info", label: "Running" },
    queued: { tone: "neutral", label: "Queued" },
    failed: { tone: "danger", label: "Failed" },
    disconnected: { tone: "neutral", label: "Disconnected" },
  };
  const entry = map[status] ?? { tone: "neutral" as const, label: humanize(status) };
  return (
    <Badge tone={entry.tone} dot>
      {entry.label}
    </Badge>
  );
}

export function DemoNotice({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-warning/20 bg-warning-soft px-3.5 py-2.5 text-xs leading-relaxed text-warning">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p>
        {children ?? (
          <>
            <strong className="font-semibold">Fictional demonstration data.</strong> This municipality is not a real
            jurisdiction. Every regulation, section, permit, and address below is synthetic and must not be used as
            legal or code advice.
          </>
        )}
      </p>
    </div>
  );
}

export function InfoNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-info/15 bg-info-soft px-3.5 py-2.5 text-xs leading-relaxed text-info">
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

/** An empty row that keeps table semantics intact. */
export function TableEmptyRow({ colSpan, message }: { colSpan: number; message: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-10 text-center text-xs text-ink-subtle">
        {message}
      </td>
    </tr>
  );
}

export function KeyValue({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 border-b border-line/60 py-2 last:border-0", className)}>
      <dt className="shrink-0 text-xs text-ink-subtle">{label}</dt>
      <dd className="min-w-0 text-right text-xs font-medium text-ink">{children}</dd>
    </div>
  );
}

export function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
      {description ? <p className="mt-0.5 text-xs text-ink-muted">{description}</p> : null}
    </div>
  );
}
