"use client";
import React, { forwardRef, SelectHTMLAttributes, ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export type SelectSize = "sm" | "md" | "lg";

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  label?: string;
  error?: string;
  size?: SelectSize;
  fullWidth?: boolean;
  icon?: ReactNode;
}

const sizeStyles: Record<SelectSize, string> = {
  sm: "h-8 text-[13px] pl-3 pr-8 rounded-lg",
  md: "h-10 text-sm pl-3.5 pr-9 rounded-lg",
  lg: "h-11 text-[15px] pl-4 pr-10 rounded-lg",
};

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      error,
      size = "md",
      fullWidth = true,
      icon,
      className = "",
      id,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
      <div className={`${fullWidth ? "w-full" : "w-auto"} space-y-1.5`}>
        {label && (
          <label htmlFor={selectId} className="block text-xs font-bold text-[#1d1b2e] select-none">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {icon && (
            <span className="absolute left-3 text-[#5b5670] pointer-events-none shrink-0 flex items-center">
              {icon}
            </span>
          )}
          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            className={`
              appearance-none w-full bg-[#fffdf7] text-[#1d1b2e] font-semibold
              border-2 ${error ? "border-red-500 shadow-[0_2px_0_#ef4444]" : "border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] focus:shadow-[0_4px_0_#1d1b2e]"}
              focus:outline-none rounded-xl
              transition-all duration-150 ease-out cursor-pointer
              disabled:opacity-50 disabled:pointer-events-none
              ${sizeStyles[size]}
              ${icon ? "pl-9" : ""}
              ${className}
            `}
            {...props}
          >
            {children}
          </select>
          <span className="absolute right-3 text-[#1d1b2e] pointer-events-none flex items-center">
            <ChevronDown className="w-4 h-4" />
          </span>
        </div>
        {error && <p className="text-xs text-red-600 font-bold mt-1">{error}</p>}
      </div>
    );
  }
);

Select.displayName = "Select";
export default Select;
