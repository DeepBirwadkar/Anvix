import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[80px] w-full rounded-xl border-2 border-[#1d1b2e] bg-[#fffdf7] px-3.5 py-2.5 text-sm text-[#1d1b2e] placeholder:text-[#5b5670]/60 shadow-[0_2px_0_#1d1b2e] outline-none transition-all focus:shadow-[0_4px_0_#1d1b2e] disabled:cursor-not-allowed disabled:opacity-50",
          error && "border-red-500 shadow-[0_2px_0_#ef4444]",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export { Textarea };
