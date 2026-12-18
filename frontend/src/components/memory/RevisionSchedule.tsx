"use client";

import { Calendar, Clock, CheckCircle2 } from "lucide-react";

export interface RevisionItem {
  topic: string;
  dueDate: string;
  intervalDays: number;
  retention: number;
}

interface RevisionScheduleProps {
  schedule?: RevisionItem[];
}

export default function RevisionSchedule({ schedule = [] }: RevisionScheduleProps) {
  return (
    <div className="rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 space-y-4 shadow-[0_6px_0_#1d1b2e]">
      <h3 className="font-display font-bold text-sm sm:text-base text-[#1d1b2e] flex items-center justify-between">
        <span className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#1d1b2e]" />
          <span>SM-2 Spaced Revision Schedule</span>
        </span>
        <span className="text-[11px] text-[#5b5670] font-mono font-bold">Adaptive Timing</span>
      </h3>

      {schedule.length > 0 ? (
        <div className="space-y-2.5">
          {schedule.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between p-3.5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] text-xs"
            >
              <div>
                <p className="font-display font-bold text-[#1d1b2e]">{item.topic}</p>
                <p className="text-[#5b5670] text-[10px] font-bold">Interval: {item.intervalDays} days &bull; Retention: {item.retention}%</p>
              </div>
              <div className="text-right">
                <span
                  className={`px-3 py-1 rounded-xl text-[10px] font-bold border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] ${
                    item.retention < 60
                      ? "text-[#dc2626] bg-[#fee2e2]"
                      : "text-[#1d1b2e] bg-[#ffc53d]"
                  }`}
                >
                  {item.dueDate}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-6 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] text-center space-y-1.5 text-xs text-[#5b5670]">
          <CheckCircle2 className="w-6 h-6 text-[#2fb27a] mx-auto mb-1" />
          <p className="font-bold text-[#1d1b2e]">No pending revisions</p>
          <p className="text-[11px] text-[#5b5670] font-medium">
            All your studied topics are currently within optimal retention intervals. Complete new study sessions to schedule spaced reinforcement.
          </p>
        </div>
      )}
    </div>
  );
}
