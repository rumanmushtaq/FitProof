import { PencilLine, ScanText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export const SENIORITY_OPTIONS = [
  { value: "", label: "Not specified" },
  { value: "intern", label: "Intern" },
  { value: "junior", label: "Junior" },
  { value: "mid", label: "Mid-level" },
  { value: "senior", label: "Senior" },
  { value: "lead", label: "Lead" },
  { value: "principal", label: "Principal" },
  { value: "manager", label: "Manager" },
] as const;

export function seniorityLabel(s: string | null | undefined) {
  if (!s || s === "unknown") return null;
  return SENIORITY_OPTIONS.find((o) => o.value === s)?.label ?? s.charAt(0).toUpperCase() + s.slice(1);
}

type Mode = "llm" | "heuristic" | "manual" | null | undefined;

export function ExtractionBadge({ mode }: { mode: Mode }) {
  if (mode === "llm")
    return (
      <Badge tone="primary" title="Requirements extracted by AI">
        <Sparkles aria-hidden /> AI
      </Badge>
    );
  if (mode === "manual")
    return (
      <Badge tone="info" title="Requirements edited by you">
        <PencilLine aria-hidden /> Edited
      </Badge>
    );
  if (mode === "heuristic")
    return (
      <Badge tone="neutral" title="Requirements extracted with rule-based parsing">
        <ScanText aria-hidden /> Rule-based
      </Badge>
    );
  return null;
}

export const fmtYears = (n: number | null | undefined) => (n == null ? null : `${Number.isInteger(n) ? n : n.toFixed(1)}+ yrs`);
