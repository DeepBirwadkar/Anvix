"use client";

import { Activity, Brain } from "lucide-react";

export interface HeatmapTopic {
  name: string;
  score: number;
}

interface TopicHeatmapProps {
  topics?: HeatmapTopic[];
}

export default function TopicHeatmap({ topics = [] }: TopicHeatmapProps) {
  const getIntensityClass = (score: number) => {
    if (score >= 85) return "bg-[#2fb27a]/20 text-[#1d1b2e] border-2 border-[#2fb27a] shadow-[0_2px_0_#2fb27a]";
    if (score >= 70) return "bg-[#ffc53d]/30 text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]";
    if (score >= 60) return "bg-[#fff1c2] text-[#1d1b2e] border-2 border-[#1d1b2e]";
    return "bg-[#fee2e2] text-[#dc2626] border-2 border-[#dc2626]";
  };

  return (
    <div className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 space-y-4 shadow-[0_6px_0_#1d1b2e]">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-bold text-sm sm:text-base text-[#1d1b2e] flex items-center gap-2">
          <Brain className="w-4 h-4 text-[#1d1b2e]" />
          <span>Topic Mastery Heatmap</span>
        </h3>
        <span className="text-xs text-[#5b5670] font-mono font-bold">{topics.length} topics</span>
      </div>

      {topics.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {topics.map((t) => (
            <div
              key={t.name}
              className={`p-3 rounded-xl flex flex-col justify-between transition-all ${getIntensityClass(t.score)}`}
            >
              <span className="text-xs font-bold truncate text-[#1d1b2e]">{t.name}</span>
              <span className="font-mono text-sm font-bold mt-2">{t.score}%</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-6 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-center space-y-1.5 text-xs text-[#5b5670]">
          <Activity className="w-6 h-6 text-[#5b5670] mx-auto mb-1" />
          <p className="font-bold text-[#1d1b2e]">No mastery data available</p>
          <p className="text-[11px] text-[#5b5670] font-medium">
            Study topics or take quizzes to generate your mastery heatmap.
          </p>
        </div>
      )}
    </div>
  );
}
