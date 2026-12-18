"use client";
import React, { ReactNode } from "react";

export type BadgeVariant =
  | "default"
  | "brand"
  | "ai"
  | "success"
  | "warning"
  | "danger"
  | "neutral"
  | "outline"
  | "storage"
  | "iris"
  | "spark"
  | "verdant";

export interface BadgeProps {
  variant?: BadgeVariant;
  size?: "sm" | "md";
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
}

const variantStyles: Record<BadgeVariant, string> = {
  default: "bg-[#fffdf7] text-[#1d1b2e] border-2 border-[#1d1b2e] shadow-[1px_1px_0px_#1d1b2e]",
  brand: "bg-[#ffc53d] text-[#1d1b2e] border-2 border-[#1d1b2e] font-bold shadow-[1px_1px_0px_#1d1b2e]",
  ai: "bg-[#1d1b2e] text-[#fffdf7] border-2 border-[#1d1b2e] font-bold",
  success: "bg-[#2fb27a]/20 text-[#1d1b2e] border-2 border-[#2fb27a] font-bold",
  warning: "bg-[#ffc53d]/30 text-[#1d1b2e] border-2 border-[#1d1b2e] font-semibold",
  danger: "bg-[#dc2626]/20 text-[#dc2626] border-2 border-[#dc2626] font-semibold",
  neutral: "bg-[#fff1c2] text-[#3c3852] border-2 border-[#1d1b2e]/30 font-semibold",
  outline: "bg-transparent text-[#1d1b2e] border-2 border-[#1d1b2e]",
  storage: "bg-[#fffdf7] text-[#1d1b2e] border-2 border-[#1d1b2e] font-semibold",
  // Legacy aliases
  iris: "bg-[#ffc53d] text-[#1d1b2e] border-2 border-[#1d1b2e] font-bold shadow-[1px_1px_0px_#1d1b2e]",
  spark: "bg-[#fff1c2] text-[#1d1b2e] border-2 border-[#1d1b2e] font-semibold",
  verdant: "bg-[#2fb27a]/20 text-[#1d1b2e] border-2 border-[#2fb27a] font-bold",
};

const sizeStyles = {
  sm: "text-[11px] px-2 py-0.5 rounded gap-1 font-mono uppercase tracking-wider font-semibold",
  md: "text-xs px-2.5 py-1 rounded-md gap-1.5 font-medium",
};

export function Badge({
  variant = "default",
  size = "sm",
  children,
  className = "",
  icon,
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center shrink-0 select-none ${variantStyles[variant] || variantStyles.default} ${
        sizeStyles[size]
      } ${className}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

export default Badge;
