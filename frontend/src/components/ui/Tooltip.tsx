"use client";
import { useState, ReactNode, useRef } from "react";

interface TooltipProps {
  content: string;
  children: ReactNode;
  position?: "top" | "bottom";
  className?: string;
}

/**
 * Dala Tooltip — Floating text on dark backdrop, ash-gray to bone-white,
 * subtle fade animation. No borders or shadows.
 */
export default function Tooltip({
  content,
  children,
  position = "top",
  className = "",
}: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout>();

  const show = () => {
    clearTimeout(timeoutRef.current);
    setVisible(true);
  };

  const hide = () => {
    timeoutRef.current = setTimeout(() => setVisible(false), 100);
  };

  const positionClass =
    position === "top"
      ? "bottom-full left-1/2 -translate-x-1/2 mb-2"
      : "top-full left-1/2 -translate-x-1/2 mt-2";

  return (
    <div
      className={`relative inline-flex ${className}`}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {visible && (
        <div
          className={`absolute ${positionClass} px-3 py-1.5 bg-[#1d1b2e] text-[#fffdf7] text-xs font-bold rounded-xl border-2 border-[#1d1b2e] shadow-[0_3px_0_#ffc53d] whitespace-nowrap pointer-events-none animate-fade-in z-50`}
          role="tooltip"
        >
          {content}
        </div>
      )}
    </div>
  );
}
