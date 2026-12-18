"use client";

interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeMap = {
  sm: "w-[16px] h-[16px] border-[1.5px]",
  md: "w-4 h-4 border-2",
  lg: "w-8 h-8 border-[2.5px]",
};

/**
 * Dala Spinner — Violet ring on void, animated rotation.
 */
export default function Spinner({ size = "md", className = "" }: SpinnerProps) {
  return (
    <div
      className={`
        ${sizeMap[size]}
        rounded-full
        border-[#1d1b2e]/20
        border-t-[#ffc53d]
        animate-spin
        ${className}
      `}
      role="status"
      aria-label="Loading"
    />
  );
}
