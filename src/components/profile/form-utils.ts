import type { FieldError, FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { AppErrorShape } from "@/lib/result";

/**
 * Map server `fieldErrors` (keys are Zod paths like "endDate" or "achievements.2")
 * onto react-hook-form. Also stores the general message under `root.server` so the
 * form can render it when no field matched.
 */
export function applyServerErrors<T extends FieldValues>(setError: UseFormSetError<T>, error: AppErrorShape) {
  let focus = true;
  for (const [key, messages] of Object.entries(error.fieldErrors ?? {})) {
    if (key === "_" || !messages[0]) continue;
    setError(key as Path<T>, { type: "server", message: messages[0] }, { shouldFocus: focus });
    focus = false;
  }
  setError("root.server" as Path<T>, { type: "server", message: error.message });
}

/** "2024-03-01" → "2024-03" for <input type="month">. */
export const toMonth = (d: string | null | undefined) => (d ? d.slice(0, 7) : "");

/** First error message of a field that may be an array (e.g. "responsibilities.3"). */
export function firstError(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as FieldError & Record<string, unknown>;
  if (typeof e.message === "string" && e.message) return e.message;
  if (Array.isArray(err)) {
    for (const item of err) {
      const m = firstError(item);
      if (m) return m;
    }
  }
  if (e.root) return firstError(e.root);
  return undefined;
}

/** ARIA wiring matching the ids that <Field> renders for error/hint text. */
export function aria(id: string, error?: string, hasHint?: boolean) {
  return {
    id,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": error ? `${id}-error` : hasHint ? `${id}-hint` : undefined,
  };
}
