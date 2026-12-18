import { cn } from "@/lib/utils";

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl bg-[#fff1c2] border border-[#1d1b2e]/20",
        className
      )}
      {...props}
    />
  );
}

export { Skeleton };
