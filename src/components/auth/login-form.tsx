"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";
import { loginAction } from "@/server/actions/auth";
import { applyServerError, fieldAria } from "./form-utils";
import { PasswordInput } from "./password-input";

/** Only allow redirects back into the app; anything else falls back to /dashboard. */
export function safeNext(next: string | undefined) {
  return next && next.startsWith("/dashboard") ? next : "/dashboard";
}

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [formError, setFormError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const res = await loginAction(values);
      if (!res.ok) {
        setFormError(applyServerError(res.error, setError, ["email", "password"]));
        return;
      }
      router.push(safeNext(next));
      router.refresh();
    });
  });

  const emailErr = errors.email?.message;
  const pwErr = errors.password?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && <Alert tone="danger">{formError}</Alert>}
      <Field label="Email" htmlFor="email" error={emailErr}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" autoFocus {...fieldAria("email", emailErr)} {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={pwErr}>
        <PasswordInput id="password" autoComplete="current-password" {...fieldAria("password", pwErr)} {...register("password")} />
      </Field>
      <div className="-mt-1 flex justify-end">
        <Link href="/forgot-password" className="rounded-sm text-[13px] text-primary-soft-foreground underline-offset-4 hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
