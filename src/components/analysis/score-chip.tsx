import { scoreTone } from "@/components/ui/score";
import { cn } from "@/lib/utils";

const toneCls = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-danger-soft text-danger",
} as const;

const toneWord = { success: "strong match", warning: "partial match", danger: "weak match" } as const;

/** Compact score pill. Conveys the band in text for screen readers, not only colour. */
export function ScoreChip({ value, className, size = "md" }: { value: number; className?: string; size?: "sm" | "md" }) {
  const tone = scoreTone(value);
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-md font-semibold tabular-nums",
        size === "sm" ? "h-6 min-w-9 px-1.5 text-xs" : "h-7 min-w-11 px-2 text-[13px]",
        toneCls[tone],
        className,
      )}
    >
      {Math.round(value)}
      <span className="sr-only">
        {" "}
        out of 100, {toneWord[tone]}
      </span>
    </span>
  );
}
