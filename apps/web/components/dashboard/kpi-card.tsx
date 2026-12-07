import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { InfoTip, cn } from "@civiclayer/ui";

export interface KpiCardProps {
  label: string;
  value: string;
  definition: string;
  comparison?: { label: string; direction: "up" | "down" | "flat"; good?: boolean } | null;
  children?: React.ReactNode;
}

export function KpiCard({ label, value, definition, comparison, children }: KpiCardProps) {
  const Icon = comparison?.direction === "up" ? ArrowUpRight : comparison?.direction === "down" ? ArrowDownRight : Minus;
  return (
    <div className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1 text-xs font-medium text-ink-muted">
          {label}
          <InfoTip label="What this metric means">{definition}</InfoTip>
        </p>
      </div>
      <p className="metric mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] text-ink">{value}</p>
      {comparison ? (
        <p
          className={cn(
            "mt-2 inline-flex items-center gap-1 text-2xs",
            comparison.good === true && "text-success",
            comparison.good === false && "text-warning",
            comparison.good === undefined && "text-ink-subtle",
          )}
        >
          <Icon className="h-3 w-3" aria-hidden />
          {comparison.label}
        </p>
      ) : null}
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}
