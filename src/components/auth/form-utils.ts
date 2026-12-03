import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { AppErrorShape } from "@/lib/result";

/**
 * Maps server-side fieldErrors onto react-hook-form fields. Returns a form-level message
 * when the error is not (entirely) attributable to a known field, else null.
 */
export function applyServerError<T extends FieldValues>(error: AppErrorShape, setError: UseFormSetError<T>, fields: readonly Path<T>[]): string | null {
  let mapped = false;
  if (error.fieldErrors) {
    for (const [key, messages] of Object.entries(error.fieldErrors)) {
      const field = fields.find((f) => f === key);
      const message = messages[0];
      if (field && message) {
        setError(field, { type: "server", message }, { shouldFocus: !mapped });
        mapped = true;
      }
    }
  }
  return mapped && error.code === "VALIDATION" ? null : error.message;
}

/** aria props for an input rendered inside <Field htmlFor={id}>. */
export const fieldAria = (id: string, error?: string, describedBy?: string) => ({
  "aria-invalid": error ? true : undefined,
  "aria-describedby": [error ? `${id}-error` : null, describedBy ?? null].filter(Boolean).join(" ") || undefined,
});
