"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { resetSchema } from "@/lib/validation/auth";
import { resetPasswordAction } from "@/server/actions/auth";
import { applyServerError, fieldAria } from "./form-utils";
import { PasswordChecklist, PasswordInput } from "./password-input";

type ResetInput = z.infer<typeof resetSchema>;

export function ResetPasswordForm({ token }: { token: string }) {
  const [pending, startTransition] = React.useTransition();
  const [done, setDone] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<ResetInput>({ resolver: zodResolver(resetSchema), defaultValues: { token, password: "", confirm: "" } });

  const password = watch("password") ?? "";

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const res = await resetPasswordAction(values);
      if (!res.ok) {
        setFormError(applyServerError(res.error, setError, ["password", "confirm"]));
        return;
      }
      setDone(true);
    });
  });

  if (done) {
    return (
      <div className="flex flex-col items-center text-center" role="status">
        <span className="grid size-11 place-items-center rounded-full bg-success-soft">
          <CheckCircle2 className="size-5 text-success" aria-hidden />
        </span>
        <h2 className="mt-4 text-base font-semibold">Password updated</h2>
        <p className="mt-2 text-sm text-muted-foreground">You can now sign in with your new password.</p>
        <Button asChild size="lg" className="mt-6 w-full">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  const pwErr = errors.password?.message;
  const confirmErr = errors.confirm?.message;
  // A token schema failure means the link itself is malformed.
  const tokenErr = errors.token ? "This reset link is invalid. Request a new one." : undefined;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {(formError || tokenErr) && (
        <Alert tone="danger">
          {formError ?? tokenErr}{" "}
          <Link href="/forgot-password" className="font-medium text-primary-soft-foreground underline underline-offset-4">
            Request a new link
          </Link>
        </Alert>
      )}
      <input type="hidden" {...register("token")} />
      <Field label="New password" htmlFor="password" error={pwErr}>
        <PasswordInput id="password" autoComplete="new-password" autoFocus {...fieldAria("password", pwErr, "password-rules")} {...register("password")} />
      </Field>
      <PasswordChecklist id="password-rules" value={password} />
      <Field label="Confirm new password" htmlFor="confirm" error={confirmErr}>
        <PasswordInput id="confirm" autoComplete="new-password" {...fieldAria("confirm", confirmErr)} {...register("confirm")} />
      </Field>
      <Button type="submit" size="lg" className="mt-1 w-full" loading={pending}>
        {pending ? "Updating…" : "Set new password"}
      </Button>
    </form>
  );
}
