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
  Cell,
} from "recharts";
import { ChartCard } from "./ChartCard";
import { ChartTooltip } from "./ChartTooltip";

export interface TopicMasteryItem {
  topic: string;
  mastery: number; // 0-100
}

interface TopicMasteryChartProps {
  data?: TopicMasteryItem[];
  loading?: boolean;
  className?: string;
}

const defaultTopics: TopicMasteryItem[] = [
  { topic: "Operating Systems", mastery: 92 },
  { topic: "Data Structures", mastery: 84 },
  { topic: "Computer Networks", mastery: 76 },
  { topic: "Database Systems", mastery: 68 },
  { topic: "Algorithms", mastery: 52 },
];

export function TopicMasteryChart({
  data,
  loading = false,
  className,
}: TopicMasteryChartProps) {
  // Emerald for >=80%, Golden Amber for 60-79%, Coral Red for <60%
  const getBarColor = (score: number) => {
    if (score >= 80) return "#2fb27a";
    if (score >= 60) return "#ffc53d";
    return "#ff6b6b";
  };

  return (
    <ChartCard
      title="Topic Mastery Comparison"
      subtitle="Evaluation scores across core subjects"
      loading={loading}
      empty={!data || data.length === 0}
      className={className}
      legend={
        <div className="flex items-center gap-3 text-[11px] font-mono font-bold text-[#5b5670]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2fb27a] border border-[#1d1b2e]" />
            <span>&ge;80%</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffc53d] border border-[#1d1b2e]" />
            <span>60-79%</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ff6b6b] border border-[#1d1b2e]" />
            <span>&lt;60%</span>
          </span>
        </div>
      }
    >
      <div className="w-full h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            layout="vertical"
            data={data}
            margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
          >
            <CartesianGrid stroke="rgba(29,27,46,0.08)" strokeDasharray="3 3" horizontal={false} />
            <XAxis
              type="number"
              domain={[0, 100]}
              stroke="#5b5670"
              fontSize={11}
              unit="%"
              tickLine={false}
              axisLine={{ stroke: "rgba(29,27,46,0.2)" }}
            />
            <YAxis
              dataKey="topic"
              type="category"
              stroke="#1d1b2e"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              width={120}
              tickFormatter={(val: string) => (val.length > 15 ? `${val.slice(0, 15)}...` : val)}
            />
            <Tooltip content={<ChartTooltip />} />
            <Bar
              dataKey="mastery"
              name="Mastery"
              stroke="#1d1b2e"
              strokeWidth={1.5}
              radius={[0, 6, 6, 0]}
              barSize={15}
            >
              {(data || []).map((entry, index) => (
                <Cell key={`cell-${index}`} fill={getBarColor(entry.mastery)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
