"use client";

interface AvatarProps {
  src?: string;
  alt?: string;
  fallback?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeMap = {
  sm: "w-[28px] h-[28px] text-caption",
  md: "w-[40px] h-[40px] text-[14px]",
  lg: "w-[64px] h-[64px] text-body",
};

/**
 * Dala Avatar — Rounded-rectangle (24px radius) image crop.
 * No border, no shadow per team card spec. Falls back to initials.
 */
export default function Avatar({
  src,
  alt = "",
  fallback = "U",
  size = "md",
  className = "",
}: AvatarProps) {
  return (
    <div
      className={`
        ${sizeMap[size]}
        rounded-2xl overflow-hidden
        flex items-center justify-center shrink-0
        border-2 border-[#1d1b2e] bg-[#ffc53d] text-[#1d1b2e] font-display font-bold shadow-[0_2px_0_#1d1b2e]
        ${className}
      `}
    >
      {src ? (
        <img src={src} alt={alt} className="w-full h-full object-cover" />
      ) : (
        <span>{fallback}</span>
      )}
    </div>
  );
}
