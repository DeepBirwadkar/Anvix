"use client";

import React from "react";
import Link from "next/link";

interface AnvixIconProps {
  size?: number;
  className?: string;
  id?: string;
}

/**
 * Anvix Icon Mark: Official technical blueprint triangle mark in saffron yellow.
 */
export function AnvixIcon({ size = 28, className = "", id }: AnvixIconProps) {
  return (
    <div
      id={id}
      style={{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.52)}px` }}
      className={`rounded-full bg-[#ffc53d] border-[2.2px] border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] flex items-center justify-center font-black text-[#1d1b2e] font-display select-none shrink-0 ${className}`}
      aria-label="Anvix Icon"
    >
      A
    </div>
  );
}

interface AnvixLogoProps {
  size?: number; // Height of the icon mark in pixels
  showWordmark?: boolean;
  className?: string;
  linkHref?: string;
  id?: string;
}

/**
 * Anvix Brand Logo: Official landing page tactile icon + "ANVIX" wordmark.
 */
export function AnvixLogo({
  size = 28,
  showWordmark = true,
  className = "",
  linkHref,
  id,
}: AnvixLogoProps) {
  const textSize = Math.round(size * 0.78);

  const content = (
    <div className={`inline-flex items-center gap-2 select-none ${className}`} id={id}>
      <AnvixIcon size={size} />
      {showWordmark && (
        <span
          className="font-display font-bold tracking-tight text-[#1d1b2e] flex items-center leading-none"
          style={{
            fontSize: `${textSize}px`,
          }}
        >
          ANVIX
        </span>
      )}
    </div>
  );

  if (linkHref) {
    return (
      <Link href={linkHref} className="inline-flex items-center hover:opacity-90 transition-opacity">
        {content}
      </Link>
    );
  }

  return content;
}

export default AnvixLogo;
