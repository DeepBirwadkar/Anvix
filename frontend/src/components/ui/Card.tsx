"use client";
import React, { forwardRef, HTMLAttributes } from "react";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "elevated" | "interactive" | "outline";
  padding?: "none" | "sm" | "md" | "lg";
  rounded?: "md" | "lg" | "xl" | "2xl";
}

const paddingStyles = {
  none: "p-0",
  sm: "p-3 sm:p-4",
  md: "p-5 sm:p-6",
  lg: "p-6 sm:p-8",
};

const variantStyles = {
  default:
    "bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] text-[#1d1b2e]",
  elevated:
    "bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_6px_0_#1d1b2e] text-[#1d1b2e]",
  interactive:
    "bg-[#fffdf7] border-[2.5px] border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] hover:shadow-[0_6px_0_#1d1b2e] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_2px_0_#1d1b2e] transition-all duration-150 cursor-pointer text-[#1d1b2e]",
  outline:
    "bg-transparent border-[2.5px] border-[#1d1b2e] text-[#1d1b2e]",
};

export const Card = forwardRef<HTMLDivElement, CardProps>(
  (
    {
      variant = "default",
      padding = "md",
      rounded = "2xl",
      className = "",
      children,
      ...props
    },
    ref
  ) => {
    const roundedStyles = {
      md: "rounded-lg",
      lg: "rounded-xl",
      xl: "rounded-2xl",
      "2xl": "rounded-2xl",
    };

    return (
      <div
        ref={ref}
        className={`${variantStyles[variant]} ${paddingStyles[padding]} ${roundedStyles[rounded]} ${className}`}
        {...props}
      >
        {children}
      </div>
    );
  }
);

Card.displayName = "Card";

export function CardHeader({
  title,
  subtitle,
  action,
  className = "",
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-start justify-between gap-4 mb-4 ${className}`}>
      <div className="space-y-1">
        <h3 className="font-display font-bold text-[#1d1b2e] text-base sm:text-lg leading-snug">{title}</h3>
        {subtitle && <p className="text-xs sm:text-sm text-[#5b5670] leading-relaxed">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardContent({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`space-y-4 ${className}`}>{children}</div>;
}

export function CardFooter({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`pt-4 border-t-2 border-[#1d1b2e]/15 flex items-center justify-between gap-3 ${className}`}>
      {children}
    </div>
  );
}
