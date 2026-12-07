import { cn } from "@civiclayer/ui";

export function MetricCard({
  label,
  value,
  detail,
  tone = "neutral",
}: {
  label: string;
  value: string | number;
  detail?: string;
  tone?: "neutral" | "warning" | "danger" | "success" | "brand";
}) {
  return (
    <div className="rounded-card border border-line bg-surface p-4 shadow-card">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p
        className={cn(
          "metric mt-2 text-[26px] font-semibold leading-none tracking-[-0.02em]",
          tone === "neutral" && "text-ink",
          tone === "warning" && "text-warning",
          tone === "danger" && "text-danger",
          tone === "success" && "text-success",
          tone === "brand" && "text-brand",
        )}
      >
        {value}
      </p>
      {detail ? <p className="mt-2 text-2xs leading-relaxed text-ink-subtle">{detail}</p> : null}
    </div>
  );
}
