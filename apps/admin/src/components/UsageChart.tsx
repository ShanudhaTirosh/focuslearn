import React from "react";

export interface UsageChartPoint {
  label: string;
  minutes: number;
}

export function UsageChart({ data }: { data: UsageChartPoint[] }) {
  const max = Math.max(60, ...data.map((d) => d.minutes));
  const width = 520;
  const height = 160;
  const barWidth = data.length > 0 ? Math.floor((width - 40) / data.length) - 12 : 32;

  return (
    <div className="panel" style={{ padding: 16, marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Daily Screen Time (Minutes)</span>
        <span style={{ fontSize: 12, color: "var(--color-ink-3)" }}>Pilot Fleet Summary</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", height: 160, overflow: "visible" }}>
        {data.map((pt, i) => {
          const barH = Math.round((pt.minutes / max) * 110);
          const x = 24 + i * (barWidth + 12);
          const y = 124 - barH;
          return (
            <g key={pt.label}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={4}
                fill="var(--color-coollabs)"
              />
              <text x={x + barWidth / 2} y={y - 6} textAnchor="middle" fill="var(--color-ink-2)" fontSize="11">
                {pt.minutes}m
              </text>
              <text x={x + barWidth / 2} y={146} textAnchor="middle" fill="var(--color-ink-3)" fontSize="11">
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
