import * as React from "react";
import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-3xl bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] space-y-3.5",
        className
      )}
    >
      <div className="w-14 h-14 rounded-2xl bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] flex items-center justify-center text-[#1d1b2e]">
        <Icon className="w-7 h-7 stroke-[2]" />
      </div>
      <div className="space-y-1 max-w-sm">
        <h4 className="text-base font-display font-bold text-[#1d1b2e]">{title}</h4>
        {description && (
          <p className="text-xs sm:text-sm text-[#5b5670] leading-relaxed">{description}</p>
        )}
      </div>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
