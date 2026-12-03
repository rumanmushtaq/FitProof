export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "LIMIT_REACHED"
  | "AI_NOT_CONFIGURED"
  | "AI_FAILED"
  | "NOT_CONFIGURED"
  | "INTERNAL";

export interface AppErrorShape {
  code: ErrorCode;
  message: string;
  fieldErrors?: Record<string, string[]>;
}
export type Result<T> = { ok: true; data: T } | { ok: false; error: AppErrorShape };

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
  toJSON(): AppErrorShape {
    return { code: this.code, message: this.message, fieldErrors: this.fieldErrors };
  }
}

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
