"use client";

import React from "react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { ChartCard } from "./ChartCard";
import { ChartTooltip } from "./ChartTooltip";

export interface ReadinessFactor {
  subject: string; // factor name
  score: number; // 0-100
  fullMark: number;
}

interface CognitiveReadinessChartProps {
  factors?: ReadinessFactor[];
  scorePct?: number;
  confidenceBand?: string;
  loading?: boolean;
  className?: string;
}

const defaultFactors: ReadinessFactor[] = [
  { subject: "Concepts", score: 85, fullMark: 100 },
  { subject: "Recall", score: 78, fullMark: 100 },
  { subject: "Rubric", score: 88, fullMark: 100 },
  { subject: "Compliance", score: 92, fullMark: 100 },
  { subject: "Application", score: 74, fullMark: 100 },
];

export function CognitiveReadinessChart({
  factors,
  scorePct = 0,
  confidenceBand = "Calibrating",
  loading = false,
  className,
}: CognitiveReadinessChartProps) {
  const isEmpty = !factors || factors.length === 0;

  return (
    <ChartCard
      title="Cognitive Readiness Profile"
      subtitle={isEmpty ? "Calibrates as you complete study sessions and evaluations" : `Curriculum preparedness index (${confidenceBand})`}
      loading={loading}
      empty={isEmpty}
      emptyMessage="No cognitive evaluation data yet. Complete your first study session to calibrate."
      className={className}
      legend={
        !isEmpty && scorePct > 0 ? (
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-[#1d1b2e] bg-[#fff1c2] px-2.5 py-0.5 rounded-full border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]">
              Score: {scorePct}%
            </span>
          </div>
        ) : null
      }
    >
      <div className="w-full h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="75%" data={factors || []}>
            <PolarGrid stroke="rgba(29,27,46,0.14)" />
            <PolarAngleAxis
              dataKey="subject"
              stroke="#1d1b2e"
              fontSize={10}
              tickLine={false}
            />
            <PolarRadiusAxis
              angle={30}
              domain={[0, 100]}
              stroke="#5b5670"
              fontSize={9}
              tick={false}
              axisLine={false}
            />
            <Tooltip content={<ChartTooltip />} />
            <Radar
              name="Readiness Index"
              dataKey="score"
              stroke="#8052ff"
              fill="#8052ff"
              fillOpacity={0.28}
              strokeWidth={2.5}
              dot={{ r: 3.5, fill: "#ffc53d", stroke: "#1d1b2e", strokeWidth: 1.5 }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
