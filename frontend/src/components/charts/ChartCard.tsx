"use client";

import React, { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { BarChart3, AlertCircle } from "lucide-react";

export interface ChartCardProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  legend?: ReactNode;
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  children: ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  subtitle,
  action,
  legend,
  loading = false,
  error = null,
  empty = false,
  emptyMessage = "No analytics data recorded yet.",
  children,
  className,
}: ChartCardProps) {
  return (
    <div
      className={cn(
        "rounded-3xl border-[2.5px] border-[#1d1b2e] bg-[#fffdf7] p-6 shadow-[0_6px_0_#1d1b2e] flex flex-col justify-between space-y-4",
        className
      )}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-base font-display font-bold text-[#1d1b2e] tracking-tight">{title}</h3>
          {subtitle && <p className="text-xs text-[#5b5670] leading-relaxed font-medium">{subtitle}</p>}
        </div>
        {(action || legend) && (
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {legend}
            {action}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="w-full flex-1 min-h-[220px] flex items-center justify-center">
        {loading ? (
          <div className="w-full h-full min-h-[220px] space-y-3 p-2">
            <Skeleton className="w-full h-8" />
            <Skeleton className="w-full h-36" />
            <div className="flex justify-between gap-2">
              <Skeleton className="w-16 h-4" />
              <Skeleton className="w-16 h-4" />
              <Skeleton className="w-16 h-4" />
            </div>
          </div>
        ) : error ? (
          <div className="p-6 text-center space-y-2">
            <AlertCircle className="w-8 h-8 text-[#dc2626] mx-auto" />
            <p className="text-xs text-[#dc2626] font-bold">{error}</p>
          </div>
        ) : empty ? (
          <EmptyState
            icon={BarChart3}
            title="No Data Available"
            description={emptyMessage}
            className="border-none shadow-none bg-transparent p-4"
          />
        ) : (
          <div className="w-full h-full">{children}</div>
        )}
      </div>
    </div>
  );
}
