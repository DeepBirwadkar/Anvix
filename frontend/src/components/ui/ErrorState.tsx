import * as React from "react";
import { cn } from "@/lib/utils";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "./Button";

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong",
  message = "Failed to load learning data. Please check your network and try again.",
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center p-6 text-center rounded-3xl bg-[#fee2e2] border-2 border-[#dc2626] shadow-[0_4px_0_#dc2626] space-y-3",
        className
      )}
    >
      <div className="w-12 h-12 rounded-2xl bg-[#fffdf7] border-2 border-[#dc2626] flex items-center justify-center text-[#dc2626] shadow-[0_2px_0_#dc2626]">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <div className="space-y-1 max-w-md">
        <h4 className="text-sm font-display font-bold text-[#dc2626]">{title}</h4>
        <p className="text-xs text-[#1d1b2e] font-medium">{message}</p>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          icon={<RotateCcw className="w-3.5 h-3.5" />}
          onClick={onRetry}
        >
          Try Again
        </Button>
      )}
    </div>
  );
}
