"use client";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export interface TopicCardProps {
  name?: string;
  title?: string;
  subject?: string;
  category?: string;
  retentionPct?: number;
  retention?: number;
  mastery?: number;
  lastReviewDaysAgo?: number;
  tags?: string[];
  onReview?: () => void;
}

export default function TopicCard({
  name,
  title,
  subject,
  category,
  retentionPct,
  retention,
  mastery,
  lastReviewDaysAgo = 0,
  tags = [],
  onReview,
}: TopicCardProps) {
  const displayTitle = title || name || "Topic";
  const displaySubject = category || subject;
  const score = retentionPct ?? retention ?? 75;
  const isDecayed = score < 50;
  const isWarning = score >= 50 && score < 70;

  return (
    <div className="p-5 rounded-2xl bg-[#fffdf7] border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] hover:shadow-[0_6px_0_#1d1b2e] hover:translate-y-[-2px] transition-all flex flex-col justify-between space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          {displaySubject && (
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#5b5670] font-bold truncate">
              {displaySubject}
            </span>
          )}
          <Badge
            variant={isDecayed ? "danger" : isWarning ? "warning" : "success"}
            size="sm"
          >
            {score}% RETENTION
          </Badge>
        </div>
        <h4 className="text-sm font-display font-bold text-[#1d1b2e] truncate">{displayTitle}</h4>
        <div className="flex items-center gap-2 text-xs text-[#5b5670] font-medium">
          {mastery !== undefined && <span>Mastery: {mastery}%</span>}
          {mastery !== undefined && <span>•</span>}
          <span>Last reviewed {lastReviewDaysAgo === 0 ? "today" : `${lastReviewDaysAgo}d ago`}</span>
        </div>
        {tags && tags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {tags.map((tag) => (
              <span key={tag} className="text-[10px] px-2 py-0.5 rounded-lg bg-[#fff1c2] border border-[#1d1b2e] text-[#1d1b2e] font-bold">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {onReview && (
        <div className="pt-2 border-t-2 border-[#1d1b2e]/10">
          <Button
            variant={isDecayed ? "brand" : "secondary"}
            size="sm"
            fullWidth
            onClick={onReview}
          >
            Review Now
          </Button>
        </div>
      )}
    </div>
  );
}
