"use client";
import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import type { AppErrorShape, Result } from "@/lib/result";

/**
 * Run a server action that returns Result<T>. Shows a toast on error, exposes
 * pending state and field errors for forms.
 */
export function useAction<A extends unknown[], T>(action: (...args: A) => Promise<Result<T>>, opts: { success?: string; onSuccess?: (data: T) => void } = {}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<AppErrorShape | null>(null);
  const run = useCallback(
    (...args: A) =>
      new Promise<Result<T>>((resolve) => {
        start(async () => {
          const res = await action(...args);
          if (res.ok) {
            setError(null);
            if (opts.success) toast.success(opts.success);
            opts.onSuccess?.(res.data);
          } else {
            setError(res.error);
            if (!res.error.fieldErrors || res.error.code !== "VALIDATION") toast.error(res.error.message);
          }
          resolve(res);
        });
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [action, opts.success],
  );
  return { run, pending, error };
}
