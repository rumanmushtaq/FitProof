import { useId } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Mark: an "F" whose middle arm is a highlighter-green check, on the brand's
 * violet badge: fit, proven. Same drawing as src/app/icon.svg (the favicon).
 */
export function LogoMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="3" y1="2" x2="29" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${id})`} />
      <rect x="8.5" y="6.5" width="4.4" height="19" rx="2.2" fill="#fff" />
      <rect x="8.5" y="6.5" width="15" height="4.4" rx="2.2" fill="#fff" />
      <path d="M12.6 17.4l3.3 3.3 7.4-7.9" fill="none" stroke="#c6f432" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ className, href = "/", tone = "default" }: { className?: string; href?: string; tone?: "default" | "inverse" }) {
  return (
    <Link href={href} aria-label="Fitproof home" className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className={cn("font-display text-[19px] font-bold tracking-tight", tone === "inverse" ? "text-chrome-foreground" : "text-foreground")}>
        Fit<span className={tone === "inverse" ? "text-highlight" : "text-primary"}>proof</span>
      </span>
    </Link>
  );
}
