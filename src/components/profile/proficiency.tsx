"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

export const PROFICIENCY_LABEL = ["", "Beginner", "Elementary", "Intermediate", "Advanced", "Expert"] as const;

/** Read-only 5-segment proficiency meter. */
export function ProficiencyMeter({ value, className }: { value: number; className?: string }) {
  const label = `Proficiency ${value} of 5 (${PROFICIENCY_LABEL[value] ?? ""})`;
  return (
    <div className={cn("flex items-center gap-2", className)} role="img" aria-label={label} title={label}>
      <div className="flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={cn("h-1.5 w-4 rounded-full", n <= value ? "bg-primary" : "bg-muted")} />
        ))}
      </div>
      <span className="hidden w-20 text-xs text-muted-foreground sm:inline" aria-hidden>
        {PROFICIENCY_LABEL[value]}
      </span>
    </div>
  );
}

/**
 * Accessible 1-5 picker built from native radios (arrow keys work out of the box),
 * visually rendered as a segmented meter.
 */
export function ProficiencyInput({ id, name, value, onChange, invalid }: { id: string; name: string; value: number; onChange: (v: number) => void; invalid?: boolean }) {
  return (
    <div className="flex h-9 items-center gap-3">
      <div role="radiogroup" id={id} aria-label="Proficiency" aria-invalid={invalid || undefined} className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="group relative cursor-pointer" title={`${n} – ${PROFICIENCY_LABEL[n]}`}>
            <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" aria-label={`${n} – ${PROFICIENCY_LABEL[n]}`} />
            <span
              aria-hidden
              className={cn(
                "block h-6 w-6 rounded-md border transition-colors peer-focus-visible:ring-3 peer-focus-visible:ring-ring/30 sm:w-7",
                n <= value ? "border-primary bg-primary" : "border-border bg-muted group-hover:border-border-strong",
              )}
            />
          </label>
        ))}
      </div>
      <span className="w-20 text-xs text-muted-foreground" aria-live="polite">
        {PROFICIENCY_LABEL[value]}
      </span>
    </div>
  );
}
