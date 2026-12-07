import * as React from "react";
import {
  STATUS_LABELS,
  STATUS_TONE,
  type PermitStatus,
  type Severity,
  type VerificationStatus,
  VERIFICATION_LABELS,
  SEVERITY_LABELS,
  OUTCOME_LABELS,
  type AssessmentOutcome,
} from "@civiclayer/contracts";
import { Badge } from "./badge";
import { cn } from "./cn";

const TONE_MAP = {
  neutral: "neutral",
  info: "info",
  warning: "warning",
  danger: "danger",
  success: "success",
  brand: "brand",
} as const;

export function StatusBadge({ status, className }: { status: PermitStatus | string; className?: string }) {
  const key = status as PermitStatus;
  const label = STATUS_LABELS[key] ?? String(status).replace(/_/g, " ").toLowerCase();
  const tone = STATUS_TONE[key] ?? "neutral";
  return (
    <Badge tone={TONE_MAP[tone]} dot className={className}>
      {label}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: Severity | string }) {
  const map: Record<string, "danger" | "warning" | "info" | "neutral" | "brand"> = {
    critical: "danger",
    high: "danger",
    medium: "warning",
    low: "info",
    info: "neutral",
  };
  return (
    <Badge tone={map[severity] ?? "neutral"} size="sm">
      {SEVERITY_LABELS[severity as Severity] ?? severity}
    </Badge>
  );
}

export function OutcomeBadge({ outcome }: { outcome: AssessmentOutcome | string }) {
  const map: Record<string, "success" | "danger" | "warning" | "neutral" | "info"> = {
    satisfied: "success",
    potential_noncompliance: "danger",
    missing_information: "warning",
    not_applicable: "neutral",
    unable_to_determine: "info",
  };
  return (
    <Badge tone={map[outcome] ?? "neutral"} size="sm" dot>
      {OUTCOME_LABELS[outcome as AssessmentOutcome] ?? String(outcome).replace(/_/g, " ")}
    </Badge>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus | string }) {
  const map: Record<string, "success" | "warning" | "danger" | "neutral"> = {
    verified: "success",
    partially_verified: "warning",
    unverified: "neutral",
    rejected: "danger",
  };
  const label = VERIFICATION_LABELS[status as VerificationStatus] ?? String(status).replace(/_/g, " ");
  return (
    <Badge tone={map[status] ?? "neutral"} size="sm">
      {label}
    </Badge>
  );
}

export function Avatar({
  name,
  tone = "brand",
  size = "md",
  className,
}: {
  name: string;
  tone?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  const tones: Record<string, string> = {
    brand: "bg-brand-soft text-brand",
    info: "bg-info-soft text-info",
    success: "bg-success-soft text-success",
    warning: "bg-warning-soft text-warning",
    neutral: "bg-surface-3 text-ink-muted",
  };
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold uppercase",
        tones[tone] ?? tones.neutral,
        size === "xs" && "h-5 w-5 text-[9px]",
        size === "sm" && "h-6 w-6 text-[10px]",
        size === "md" && "h-8 w-8 text-[11px]",
        size === "lg" && "h-10 w-10 text-sm",
        className,
      )}
    >
      {initials || "?"}
    </span>
  );
}

export function ProgressBar({
  value,
  tone = "brand",
  label,
  className,
}: {
  value: number;
  tone?: "brand" | "success" | "warning" | "danger";
  label?: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const tones = {
    brand: "bg-brand",
    success: "bg-success",
    warning: "bg-warning",
    danger: "bg-danger",
  };
  return (
    <div className={cn("space-y-1", className)}>
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
      >
        <div className={cn("h-full rounded-full transition-[width] duration-300", tones[tone])} style={{ width: `${clamped}%` }} />
      </div>
      {label ? <p className="text-2xs text-ink-subtle">{label}</p> : null}
    </div>
  );
}
