"use client";

import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cn } from "@/lib/utils";

export type ProgressVariant = "purple" | "coral" | "teal" | "green" | "amber";

export interface ProgressProps
  extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> {
  value?: number;
  variant?: ProgressVariant;
  thickness?: "sm" | "md" | "lg";
}

const variantStyles: Record<ProgressVariant, string> = {
  purple: "bg-[#ffc53d]",
  coral: "bg-[#dc2626]",
  teal: "bg-[#38bdf8]",
  green: "bg-[#2fb27a]",
  amber: "bg-[#ffc53d]",
};

const thicknessStyles = {
  sm: "h-2",
  md: "h-3",
  lg: "h-4",
};

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  ProgressProps
>(({ className, value = 0, variant = "purple", thickness = "md", ...props }, ref) => (
  <ProgressPrimitive.Root
    ref={ref}
    className={cn(
      "relative w-full overflow-hidden rounded-full bg-[#fff1c2] border border-[#1d1b2e]",
      thicknessStyles[thickness],
      className
    )}
    {...props}
  >
    <ProgressPrimitive.Indicator
      className={cn(
        "h-full w-full flex-1 rounded-full transition-all duration-500 ease-out",
        variantStyles[variant]
      )}
      style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
    />
  </ProgressPrimitive.Root>
));
Progress.displayName = ProgressPrimitive.Root.displayName;

export { Progress };
