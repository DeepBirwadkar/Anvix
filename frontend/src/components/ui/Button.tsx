"use client";
import React, { forwardRef, ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant =
  | "primary"
  | "brand"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive"
  | "destructive-solid"
  | "link"
  | "ai";

export type ButtonSize =
  | "sm"
  | "md"
  | "lg"
  | "xl"
  | "icon-sm"
  | "icon-md"
  | "icon-lg";

export interface ButtonVariantOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}

export function buttonVariants({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className = "",
}: ButtonVariantOptions = {}): string {
  // Base classes: alignment, typography, transitions, focus, disabled states
  const base =
    "inline-flex items-center justify-center font-bold select-none transition-all duration-120 ease-out outline-none focus-visible:ring-2 focus-visible:ring-[#1d1b2e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fff7e8] disabled:opacity-40 disabled:pointer-events-none shrink-0 font-display";

  // Landing Page Playful Tactile Button Variants
  const variants: Record<ButtonVariant, string> = {
    // Primary / Brand: Warm Golden Yellow CTA with chunky ink border & shadow
    primary:
      "bg-[#ffc53d] text-[#1d1b2e] font-bold border-[2.5px] border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] hover:bg-[#ffd269] hover:-translate-y-0.5 hover:shadow-[0_6px_0_#1d1b2e] active:translate-y-1 active:shadow-[0_1px_0_#1d1b2e]",
    brand:
      "bg-[#ffc53d] text-[#1d1b2e] font-bold border-[2.5px] border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] hover:bg-[#ffd269] hover:-translate-y-0.5 hover:shadow-[0_6px_0_#1d1b2e] active:translate-y-1 active:shadow-[0_1px_0_#1d1b2e]",
    // AI: Solid Deep Midnight Ink with tactile shadow
    ai:
      "bg-[#1d1b2e] text-[#fffdf7] font-bold border-[2.5px] border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] hover:bg-[#3c3852] hover:-translate-y-0.5 hover:shadow-[0_6px_0_#1d1b2e] active:translate-y-1 active:shadow-[0_1px_0_#1d1b2e]",
    // Secondary: Pure Paper White surface with crisp ink border & tactile shadow
    secondary:
      "bg-[#fffdf7] text-[#1d1b2e] font-bold border-[2.5px] border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] hover:bg-[#fff7e8] hover:-translate-y-0.5 hover:shadow-[0_5px_0_#1d1b2e] active:translate-y-1 active:shadow-[0_1px_0_#1d1b2e]",
    // Outline: Transparent with solid ink border
    outline:
      "bg-transparent border-[2.5px] border-[#1d1b2e] text-[#1d1b2e] hover:bg-[#fff7e8]",
    // Ghost: Flat text button
    ghost:
      "bg-transparent text-[#3c3852] hover:text-[#1d1b2e] hover:bg-[#fff7e8]",
    // Destructive: Soft red border & background
    destructive:
      "bg-[#dc2626]/10 text-[#dc2626] border-2 border-[#dc2626]/40 hover:bg-[#dc2626]/20 active:bg-[#dc2626]/30",
    // Destructive Solid: High-emphasis red with ink border
    "destructive-solid":
      "bg-[#dc2626] text-[#ffffff] font-bold border-[2.5px] border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] hover:bg-[#b91c1c]",
    // Link: inline text
    link:
      "bg-transparent text-[#1d1b2e] hover:underline p-0 h-auto font-bold rounded-none",
  };

  // Standard Raycast Size System
  const sizes: Record<ButtonSize, string> = {
    // Small: 32px height, 12px px, 13px text, 8px radius
    sm: "h-8 px-3 text-[13px] rounded-lg gap-1.5",
    // Medium: 40px height, 16px px, 14px text, 8px radius
    md: "h-10 px-4 text-sm rounded-lg gap-2",
    // Large: 44px height, 20px px, 15px text, 8px radius
    lg: "h-11 px-5 text-[15px] rounded-lg gap-2",
    // XL: 48px height, 24px px, 16px text, 10px radius
    xl: "h-12 px-6 text-base rounded-xl gap-2.5",
    // Icon Small: 32x32 square
    "icon-sm": "h-8 w-8 p-0 rounded-lg shrink-0 justify-center",
    // Icon Medium: 36x36 square
    "icon-md": "h-9 w-9 p-0 rounded-lg shrink-0 justify-center",
    // Icon Large: 40x40 square
    "icon-lg": "h-10 w-10 p-0 rounded-lg shrink-0 justify-center",
  };

  const isIconOnly = size.startsWith("icon-");
  const widthClass = fullWidth ? "w-full" : isIconOnly ? "" : "w-auto";

  return `${base} ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${widthClass} ${className}`.trim();
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingText?: string;
  icon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      loadingText,
      icon,
      rightIcon,
      fullWidth = false,
      children,
      className = "",
      disabled,
      type = "button",
      ...props
    },
    ref
  ) => {
    const isIconOnly = size === "icon-sm" || size === "icon-md" || size === "icon-lg";

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={buttonVariants({ variant, size, fullWidth, className })}
        {...props}
      >
        {loading ? (
          <Loader2
            className={`animate-spin shrink-0 ${
              size === "sm" || size === "icon-sm"
                ? "w-3.5 h-3.5"
                : size === "xl"
                ? "w-4.5 h-4.5"
                : "w-4 h-4"
            }`}
          />
        ) : icon ? (
          <span className="shrink-0 flex items-center">{icon}</span>
        ) : null}

        {loading && loadingText ? (
          <span>{loadingText}</span>
        ) : (
          !isIconOnly && children && <span>{children}</span>
        )}

        {isIconOnly && children}

        {!loading && rightIcon && (
          <span className="shrink-0 flex items-center">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  icon: ReactNode;
  loading?: boolean;
  "aria-label": string;
  tooltip?: string;
  fullWidth?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      variant = "secondary",
      size = "md",
      icon,
      loading = false,
      "aria-label": ariaLabel,
      className = "",
      tooltip,
      title,
      ...props
    },
    ref
  ) => {
    const iconSizeKey: ButtonSize =
      size === "sm" ? "icon-sm" : size === "lg" ? "icon-lg" : "icon-md";

    return (
      <Button
        ref={ref}
        variant={variant}
        size={iconSizeKey}
        loading={loading}
        aria-label={ariaLabel}
        title={title || tooltip || ariaLabel}
        className={className}
        {...props}
      >
        <span className="shrink-0 flex items-center justify-center">{icon}</span>
      </Button>
    );
  }
);

IconButton.displayName = "IconButton";

export function ButtonGroup({
  children,
  className = "",
  gap = "sm",
}: {
  children: ReactNode;
  className?: string;
  gap?: "sm" | "md";
}) {
  const gapClass = gap === "sm" ? "gap-2" : "gap-3";
  return (
    <div className={`inline-flex flex-wrap items-center ${gapClass} ${className}`}>
      {children}
    </div>
  );
}

export default Button;
