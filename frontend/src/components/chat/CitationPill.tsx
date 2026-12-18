"use client";
import React from "react";
import { BookOpen } from "lucide-react";

interface CitationPillProps {
  title: string;
  page: number;
  confidence?: number;
}

export default function CitationPill({ title, page, confidence }: CitationPillProps) {
  return (
    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[1px_1px_0_#1d1b2e] text-[#1d1b2e] text-[11px] font-bold transition-all hover:bg-[#ffc53d] cursor-pointer select-none">
      <BookOpen className="w-3 h-3 text-[#1d1b2e]" />
      <span className="truncate max-w-[140px]">{title}</span>
      <span className="text-[#5b5670] font-mono text-[10px]">p.{page}</span>
      {confidence !== undefined && (
        <span className="text-[#1d1b2e] font-mono font-bold text-[10px]">
          {Math.round(confidence * 100)}%
        </span>
      )}
    </div>
  );
}
