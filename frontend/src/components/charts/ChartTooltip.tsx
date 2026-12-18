"use client";

import React from "react";

export interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number | string;
    color?: string;
    unit?: string;
  }>;
  label?: string;
}

export function ChartTooltip({ active, payload, label }: CustomTooltipProps) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-2xl border-2 border-[#1d1b2e] bg-[#fffdf7] p-3 shadow-[0_4px_0_#1d1b2e] space-y-1.5 min-w-[130px] z-50">
        {label && (
          <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#5b5670] border-b-2 border-[#1d1b2e] pb-1">
            {label}
          </p>
        )}
        <div className="space-y-1 pt-0.5">
          {payload.map((item, index) => (
            <div key={index} className="flex items-center justify-between text-xs gap-3">
              <span className="flex items-center gap-1.5 text-[#5b5670] font-medium">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#1d1b2e]"
                  style={{ backgroundColor: item.color || "#1d1b2e" }}
                />
                <span className="truncate">{item.name}:</span>
              </span>
              <span className="font-mono font-bold text-[#1d1b2e]">
                {item.value}
                {item.unit || ""}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
}
