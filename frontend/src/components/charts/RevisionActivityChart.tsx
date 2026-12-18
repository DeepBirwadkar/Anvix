"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { ChartCard } from "./ChartCard";
import { ChartTooltip } from "./ChartTooltip";

export interface ActivityDay {
  day: string;
  sessions: number;
}

interface RevisionActivityChartProps {
  data?: ActivityDay[];
  loading?: boolean;
  className?: string;
}

const defaultActivity: ActivityDay[] = [
  { day: "Mon", sessions: 2 },
  { day: "Tue", sessions: 4 },
  { day: "Wed", sessions: 3 },
  { day: "Thu", sessions: 5 },
  { day: "Fri", sessions: 1 },
  { day: "Sat", sessions: 6 },
  { day: "Sun", sessions: 4 },
];

export function RevisionActivityChart({
  data = defaultActivity,
  loading = false,
  className,
}: RevisionActivityChartProps) {
  return (
    <ChartCard
      title="Daily Revision Activity"
      subtitle="Study frequency and active reinforcement sessions"
      loading={loading}
      empty={!data || data.length === 0}
      className={className}
      legend={
        <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#5b5670]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#2fb27a] border border-[#1d1b2e]" />
          <span>Completed Sessions</span>
        </div>
      }
    >
      <div className="w-full h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="rgba(29,27,46,0.08)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="day"
              stroke="#5b5670"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: "rgba(29,27,46,0.15)" }}
            />
            <YAxis
              stroke="#5b5670"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <Tooltip content={<ChartTooltip />} />
            <Bar
              dataKey="sessions"
              name="Sessions"
              fill="#2fb27a"
              stroke="#1d1b2e"
              strokeWidth={1.5}
              radius={[4, 4, 0, 0]}
              barSize={20}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
