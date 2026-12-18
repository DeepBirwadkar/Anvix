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

export interface SubjectProgressItem {
  subject: string;
  completedTopics: number;
  totalTopics: number;
}

interface SubjectProgressChartProps {
  data?: SubjectProgressItem[];
  loading?: boolean;
  className?: string;
}

export function SubjectProgressChart({
  data = [],
  loading = false,
  className,
}: SubjectProgressChartProps) {
  return (
    <ChartCard
      title="Subject-wise Topic Completion"
      subtitle="Verified topics covered across active subjects"
      loading={loading}
      empty={!data || data.length === 0}
      className={className}
      legend={
        <div className="flex items-center gap-3 text-[11px] font-mono font-bold text-[#5b5670]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffc53d] border border-[#1d1b2e]" />
            <span>Mastered Topics</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#fff1c2] border border-[#1d1b2e]" />
            <span>Total Topics</span>
          </span>
        </div>
      }
    >
      <div className="w-full h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="rgba(29,27,46,0.08)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="subject"
              stroke="#5b5670"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: "rgba(29,27,46,0.15)" }}
              tickFormatter={(val: string) => (val.length > 10 ? `${val.slice(0, 10)}.` : val)}
            />
            <YAxis
              stroke="#5b5670"
              fontSize={11}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip content={<ChartTooltip />} />
            <Bar
              dataKey="completedTopics"
              name="Mastered"
              fill="#ffc53d"
              stroke="#1d1b2e"
              strokeWidth={1.5}
              radius={[4, 4, 0, 0]}
              barSize={18}
            />
            <Bar
              dataKey="totalTopics"
              name="Curriculum Total"
              fill="#fff1c2"
              stroke="#1d1b2e"
              strokeWidth={1.5}
              radius={[4, 4, 0, 0]}
              barSize={18}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
