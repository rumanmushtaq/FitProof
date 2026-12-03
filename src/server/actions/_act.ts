import "server-only";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { AppError, type Result } from "@/lib/result";

export async function act<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.toJSON() };
    if (e instanceof ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const i of e.issues) (fieldErrors[i.path.join(".") || "_"] ??= []).push(i.message);
      return { ok: false, error: { code: "VALIDATION", message: e.issues[0]?.message ?? "Invalid input", fieldErrors } };
    }
    // next/navigation redirect() and notFound() throw special errors that must propagate
    if (e && typeof e === "object" && "digest" in e && typeof (e as { digest: unknown }).digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_")) throw e;
    console.error("[action] unexpected error", e);
    return { ok: false, error: { code: "INTERNAL", message: "Something went wrong. Please try again." } };
  }
}

export const parse = <S extends ZodTypeAny>(schema: S, input: unknown): z.output<S> => schema.parse(input);
