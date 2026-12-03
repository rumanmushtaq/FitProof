"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { CardContent, CardFooter } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAction } from "@/lib/hooks/use-action";
import { changePasswordSchema } from "@/lib/validation/auth";
import { changePasswordAction } from "@/server/actions/auth";

type Values = z.input<typeof changePasswordSchema>;
const FIELDS = ["current", "password", "confirm"] as const;

export function ChangePasswordForm() {
  const { register, handleSubmit, setError, reset, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current: "", password: "", confirm: "" },
  });
  const { run, pending } = useAction(changePasswordAction, { success: "Password changed. Other sessions were signed out." });

  const onSubmit = handleSubmit(async (v) => {
    const res = await run(v);
    if (res.ok) {
      reset();
      return;
    }
    const fe = res.error.fieldErrors;
    if (fe) for (const f of FIELDS) if (fe[f]?.[0]) setError(f, { message: fe[f][0] });
  });

  const aria = (f: (typeof FIELDS)[number], hint?: boolean) => ({
    "aria-invalid": !!errors[f],
    "aria-describedby": errors[f] ? `${f}-error` : hint ? `${f}-hint` : undefined,
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <CardContent className="grid gap-4 sm:max-w-md">
        <Field label="Current password" htmlFor="current" error={errors.current?.message}>
          <Input id="current" type="password" autoComplete="current-password" {...aria("current")} {...register("current")} />
        </Field>
        <Field label="New password" htmlFor="password" error={errors.password?.message} hint="At least 10 characters, with upper- and lowercase letters and a number.">
          <Input id="password" type="password" autoComplete="new-password" {...aria("password", true)} {...register("password")} />
        </Field>
        <Field label="Confirm new password" htmlFor="confirm" error={errors.confirm?.message}>
          <Input id="confirm" type="password" autoComplete="new-password" {...aria("confirm")} {...register("confirm")} />
        </Field>
      </CardContent>
      <CardFooter className="justify-between">
        <p className="text-xs text-muted-foreground">You&apos;ll stay signed in here; other devices will be signed out.</p>
        <Button type="submit" loading={pending}>Update password</Button>
      </CardFooter>
    </form>
  );
}
