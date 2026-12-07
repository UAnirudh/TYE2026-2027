"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface StageRow {
  stage: string;
  medianDays: number | null;
  samples: number;
}

export function StageDurationChart({ stages }: { stages: StageRow[] }) {
  const data = stages
    .filter((stage) => stage.medianDays !== null)
    .slice(0, 8)
    .map((stage) => ({
      label: stage.stage.toLowerCase().replace(/_/g, " "),
      days: Number(stage.medianDays?.toFixed(1)),
      samples: stage.samples,
    }));

  if (data.length === 0) {
    return <p className="py-10 text-center text-xs text-ink-subtle">Not enough completed stage transitions yet.</p>;
  }

  return (
    <div>
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
            <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} unit="d" />
            <YAxis
              type="category"
              dataKey="label"
              width={120}
              tick={{ fontSize: 11, fill: "#475569" }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              formatter={(value: number, name) => (name === "days" ? [`${value} days`, "Median"] : [value, name])}
              contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }}
            />
            <Bar dataKey="days" fill="#1D4ED8" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-2xs text-ink-subtle">View data table</summary>
        <table className="mt-2 w-full text-left text-2xs">
          <thead>
            <tr className="text-ink-subtle">
              <th scope="col" className="py-1 font-medium">Stage</th>
              <th scope="col" className="py-1 text-right font-medium">Median days</th>
              <th scope="col" className="py-1 text-right font-medium">Transitions</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.label} className="border-t border-line/70">
                <td className="py-1 capitalize text-ink-muted">{row.label}</td>
                <td className="py-1 text-right tabular-nums">{row.days}</td>
                <td className="py-1 text-right tabular-nums text-ink-subtle">{row.samples}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export interface ForecastPoint {
  month: string;
  submitted?: number;
  expected?: number;
  low?: number;
  high?: number;
}

export function ForecastChart({ data, method }: { data: ForecastPoint[]; method: string }) {
  if (data.length === 0) {
    return <p className="py-10 text-center text-xs text-ink-subtle">No submission history to forecast from.</p>;
  }
  return (
    <div>
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} minTickGap={12} />
            <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
            <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Area
              type="monotone"
              dataKey="high"
              name="95% upper bound"
              stroke="none"
              fill="#1D4ED8"
              fillOpacity={0.08}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="low"
              name="95% lower bound"
              stroke="none"
              fill="#FFFFFF"
              fillOpacity={0.9}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="submitted"
              name="Recorded submissions"
              stroke="#475569"
              strokeWidth={1.75}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="expected"
              name="Baseline forecast"
              stroke="#1D4ED8"
              strokeWidth={1.75}
              strokeDasharray="4 3"
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-2xs leading-relaxed text-ink-subtle">{method}</p>
      <details className="mt-1">
        <summary className="cursor-pointer text-2xs text-ink-subtle">View data table</summary>
        <table className="mt-2 w-full text-left text-2xs">
          <thead>
            <tr className="text-ink-subtle">
              <th scope="col" className="py-1 font-medium">Month</th>
              <th scope="col" className="py-1 text-right font-medium">Recorded</th>
              <th scope="col" className="py-1 text-right font-medium">Forecast</th>
              <th scope="col" className="py-1 text-right font-medium">Interval</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.month} className="border-t border-line/70">
                <td className="py-1 text-ink-muted">{row.month}</td>
                <td className="py-1 text-right tabular-nums">{row.submitted ?? "—"}</td>
                <td className="py-1 text-right tabular-nums">{row.expected ?? "—"}</td>
                <td className="py-1 text-right tabular-nums text-ink-subtle">
                  {row.low !== undefined && row.high !== undefined ? `${row.low}–${row.high}` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export function AiOutcomeChart({
  confirmed,
  modified,
  dismissed,
  pending,
}: {
  confirmed: number;
  modified: number;
  dismissed: number;
  pending: number;
}) {
  const data = [
    { label: "Confirmed", count: confirmed },
    { label: "Modified", count: modified },
    { label: "Dismissed", count: dismissed },
    { label: "Pending", count: pending },
  ];
  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -22 }}>
          <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
          <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12 }} />
          <Bar dataKey="count" name="Findings" fill="#0369A1" radius={[4, 4, 0, 0]} barSize={36} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
