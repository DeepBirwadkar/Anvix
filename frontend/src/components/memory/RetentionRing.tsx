"use client";

interface RetentionRingProps {
  retention: number; // 0-100
  label?: string;
  size?: number;
}

export default function RetentionRing({ retention, label = "Memory Strength", size = 80 }: RetentionRingProps) {
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (retention / 100) * circumference;

  const getColor = (r: number) => {
    if (r >= 80) return "#2fb27a";
    if (r >= 60) return "#ffc53d";
    return "#dc2626";
  };

  return (
    <div className="flex flex-col items-center justify-center space-y-1">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke="#1d1b2e"
            strokeOpacity="0.12"
            strokeWidth="8"
          />
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke={getColor(retention)}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <span className="absolute font-mono text-sm font-bold text-[#1d1b2e]">
          {retention}%
        </span>
      </div>
      {label && <span className="text-[10px] text-[#5b5670] font-bold text-center">{label}</span>}
    </div>
  );
}
