"use client";
import React, { forwardRef, InputHTMLAttributes, ReactNode } from "react";

export type InputSize = "sm" | "md" | "lg";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: string;
  error?: string;
  helperText?: string;
  size?: InputSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const sizeStyles: Record<InputSize, { container: string; input: string; icon: string }> = {
  sm: {
    container: "h-8 text-[13px] rounded-lg",
    input: "px-2.5 text-[13px]",
    icon: "w-3.5 h-3.5",
  },
  md: {
    container: "h-10 text-sm rounded-lg",
    input: "px-3 text-sm",
    icon: "w-4 h-4",
  },
  lg: {
    container: "h-11 text-[15px] rounded-lg",
    input: "px-3.5 text-[15px]",
    icon: "w-4 h-4",
  },
};

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      size = "md",
      leftIcon,
      rightIcon,
      fullWidth = true,
      className = "",
      id,
      disabled,
      ...props
    },
    ref
  ) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
    const sz = sizeStyles[size] || sizeStyles.md;

    return (
      <div className={`${fullWidth ? "w-full" : "w-auto"} space-y-1.5`}>
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-bold text-[#1d1b2e] select-none"
          >
            {label}
          </label>
        )}
        <div
          className={`
            relative flex items-center
            bg-[#fffdf7]
            border-2 ${error ? "border-red-500 shadow-[0_2px_0_#ef4444]" : "border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] focus-within:shadow-[0_4px_0_#1d1b2e]"}
            transition-all duration-150 ease-out
            rounded-xl
            ${sz.container}
            ${disabled ? "opacity-50 pointer-events-none" : ""}
            ${className}
          `}
        >
          {leftIcon && (
            <span className="pl-3 pr-1 text-[#5b5670] shrink-0 flex items-center select-none">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            disabled={disabled}
            className={`
              w-full h-full bg-transparent
              text-[#1d1b2e] font-medium placeholder:text-[#5b5670]/60
              focus:outline-none
              ${sz.input}
              ${leftIcon ? "pl-2" : ""}
              ${rightIcon ? "pr-2" : ""}
            `}
            {...props}
          />
          {rightIcon && (
            <span className="pr-3 pl-1 text-[#5b5670] shrink-0 flex items-center select-none">
              {rightIcon}
            </span>
          )}
        </div>
        {error && (
          <p className="text-xs text-red-600 font-bold mt-1">{error}</p>
        )}
        {!error && helperText && (
          <p className="text-xs text-[#5b5670] mt-1">{helperText}</p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
export default Input;
