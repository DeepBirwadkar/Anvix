"use client";

import React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { ChartCard } from "./ChartCard";
import { ChartTooltip } from "./ChartTooltip";

export interface RetentionDataPoint {
  day: string;
  observed: number; // actual student retention
  projected: number; // Ebbinghaus baseline decay
}

interface RetentionAnalyticsChartProps {
  data?: RetentionDataPoint[];
  loading?: boolean;
  className?: string;
}

const defaultRetention: RetentionDataPoint[] = [
  { day: "Day 1", observed: 100, projected: 100 },
  { day: "Day 2", observed: 92, projected: 75 },
  { day: "Day 3", observed: 88, projected: 58 },
  { day: "Day 5", observed: 85, projected: 45 },
  { day: "Day 7", observed: 82, projected: 36 },
  { day: "Day 14", observed: 78, projected: 28 },
];

export function RetentionAnalyticsChart({
  data,
  loading = false,
  className,
}: RetentionAnalyticsChartProps) {
  return (
    <ChartCard
      title="Retention Analytics vs. Forgetting Curve"
      subtitle="Observed retention supported by spaced repetition"
      loading={loading}
      empty={!data || data.length === 0}
      className={className}
      legend={
        <div className="flex items-center gap-3 text-[11px] font-mono font-bold text-[#5b5670]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2fb27a] border border-[#1d1b2e]" />
            <span>Observed Retention</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#ff6b6b]" />
            <span>Baseline Decay</span>
          </span>
        </div>
      }
    >
      <div className="w-full h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="rgba(29,27,46,0.08)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="day"
              stroke="#5b5670"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: "rgba(29,27,46,0.2)" }}
            />
            <YAxis
              domain={[0, 100]}
              stroke="#5b5670"
              fontSize={11}
              unit="%"
              tickLine={false}
              axisLine={false}
            />
            <Tooltip content={<ChartTooltip />} />
            {/* Observed retention - Emerald mint solid line */}
            <Line
              type="monotone"
              dataKey="observed"
              name="Observed"
              stroke="#2fb27a"
              strokeWidth={2.5}
              dot={{ stroke: "#1d1b2e", strokeWidth: 1.5, r: 4, fill: "#2fb27a" }}
              activeDot={{ r: 6, stroke: "#1d1b2e", strokeWidth: 2, fill: "#ffc53d" }}
            />
            {/* Projected baseline decay - Coral dashed line */}
            <Line
              type="monotone"
              dataKey="projected"
              name="Unassisted Decay"
              stroke="#ff6b6b"
              strokeDasharray="4 4"
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
