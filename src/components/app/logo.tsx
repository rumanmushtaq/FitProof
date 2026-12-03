import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Mark: a lens over a highlighter stroke, the product's one visual idea
 * (evidence that matches the job gets highlighted).
 */
export function Logo({ className, href = "/", tone = "default" }: { className?: string; href?: string; tone?: "default" | "inverse" }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 28 28" className="size-7 shrink-0" aria-hidden>
        <rect x="3" y="15" width="17" height="7" rx="1.5" className="fill-highlight" transform="rotate(-8 11 18)" />
        <circle cx="12.5" cy="12.5" r="7" fill="none" strokeWidth="2.6" className={tone === "inverse" ? "stroke-chrome-foreground" : "stroke-foreground"} />
        <path d="m18 18 6 6" strokeWidth="2.8" strokeLinecap="round" className={tone === "inverse" ? "stroke-chrome-foreground" : "stroke-foreground"} />
      </svg>
      <span className={cn("font-display text-[17px] font-semibold tracking-tight", tone === "inverse" ? "text-chrome-foreground" : "text-foreground")}>Fitproof</span>
    </Link>
  );
}
