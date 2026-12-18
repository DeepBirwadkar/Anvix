"use client";

import React from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { ChartCard } from "./ChartCard";
import { ChartTooltip } from "./ChartTooltip";

export interface ProgressDataPoint {
  date: string;
  topicsLearned: number;
  sessionsCompleted?: number;
}

interface LearningProgressChartProps {
  data?: ProgressDataPoint[];
  loading?: boolean;
  className?: string;
}

const defaultData: ProgressDataPoint[] = [
  { date: "Mon", topicsLearned: 3, sessionsCompleted: 1 },
  { date: "Tue", topicsLearned: 5, sessionsCompleted: 2 },
  { date: "Wed", topicsLearned: 8, sessionsCompleted: 3 },
  { date: "Thu", topicsLearned: 12, sessionsCompleted: 4 },
  { date: "Fri", topicsLearned: 15, sessionsCompleted: 5 },
  { date: "Sat", topicsLearned: 19, sessionsCompleted: 7 },
  { date: "Sun", topicsLearned: 24, sessionsCompleted: 9 },
];

export function LearningProgressChart({
  data,
  loading = false,
  className,
}: LearningProgressChartProps) {
  return (
    <ChartCard
      title="Cumulative Learning Progress"
      subtitle="Track knowledge topics acquired over time"
      loading={loading}
      empty={!data || data.length === 0}
      className={className}
      legend={
        <div className="flex items-center gap-3 text-[11px] font-mono font-bold text-[#5b5670]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffc53d] border border-[#1d1b2e]" />
            <span>Topics Synthesized</span>
          </span>
        </div>
      }
    >
      <div className="w-full h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="progressGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#ffc53d" stopOpacity={0.45} />
                <stop offset="95%" stopColor="#ffc53d" stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(29,27,46,0.08)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="date"
              stroke="#5b5670"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: "rgba(29,27,46,0.2)" }}
            />
            <YAxis
              stroke="#5b5670"
              fontSize={11}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip content={<ChartTooltip />} />
            <Area
              type="monotone"
              dataKey="topicsLearned"
              name="Topics"
              stroke="#d97706"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#progressGrad)"
              dot={{ stroke: "#1d1b2e", strokeWidth: 2, r: 4, fill: "#ffc53d" }}
              activeDot={{ r: 6, stroke: "#1d1b2e", strokeWidth: 2, fill: "#ffc53d" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
