"use client";

import * as React from "react";
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@civiclayer/ui";

export interface SeriesPoint {
  bucket: string;
  submitted: number;
  decided: number;
}

const GRAINS = [
  { key: "day", label: "Daily" },
  { key: "week", label: "Weekly" },
  { key: "month", label: "Monthly" },
] as const;

function label(bucket: string, grain: string): string {
  if (grain === "month") {
    const [year, month] = bucket.split("-");
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
  }
  if (grain === "week") {
    const [year, week] = bucket.replace("W", "").split("-");
    return `W${week} '${year.slice(2)}`;
  }
  const date = new Date(`${bucket}T00:00:00`);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function SubmissionChart({ series }: { series: Record<string, SeriesPoint[]> }) {
  const [grain, setGrain] = React.useState<(typeof GRAINS)[number]["key"]>("week");
  const rows = (series[grain] ?? []).map((point) => ({ ...point, label: label(point.bucket, grain) }));

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-2xs text-ink-subtle">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-brand" aria-hidden /> Submitted
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-success" aria-hidden /> Decided
          </span>
        </div>
        <div className="inline-flex rounded-md border border-line p-0.5" role="group" aria-label="Chart granularity">
          {GRAINS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setGrain(option.key)}
              aria-pressed={grain === option.key}
              className={cn(
                "rounded px-2 py-1 text-2xs font-medium transition-colors",
                grain === option.key ? "bg-surface-2 text-ink shadow-card" : "text-ink-subtle hover:text-ink",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
            <defs>
              <linearGradient id="submittedFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1D4ED8" stopOpacity={0.18} />
                <stop offset="100%" stopColor="#1D4ED8" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="decidedFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#15803D" stopOpacity={0.14} />
                <stop offset="100%" stopColor="#15803D" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
            <Tooltip
              contentStyle={{
                borderRadius: 8,
                border: "1px solid #E2E8F0",
                boxShadow: "0 8px 24px rgba(15,23,42,0.08)",
                fontSize: 12,
              }}
              labelStyle={{ fontWeight: 600, color: "#0F172A" }}
            />
            <Area type="monotone" dataKey="submitted" name="Submitted" stroke="#1D4ED8" strokeWidth={1.75} fill="url(#submittedFill)" isAnimationActive={false} />
            <Area type="monotone" dataKey="decided" name="Decided" stroke="#15803D" strokeWidth={1.75} fill="url(#decidedFill)" isAnimationActive={false} />
            <Legend wrapperStyle={{ display: "none" }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
