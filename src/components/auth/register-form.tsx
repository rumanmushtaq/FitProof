"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { registerSchema, type RegisterInput } from "@/lib/validation/auth";
import { registerAction } from "@/server/actions/auth";
import { applyServerError, fieldAria } from "./form-utils";
import { PasswordChecklist, PasswordInput } from "./password-input";

export function RegisterForm() {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [formError, setFormError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema), defaultValues: { name: "", email: "", password: "" } });

  const password = watch("password") ?? "";

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const res = await registerAction(values);
      if (!res.ok) {
        setFormError(applyServerError(res.error, setError, ["name", "email", "password"]));
        return;
      }
      router.push(res.data.redirectTo);
      router.refresh();
    });
  });

  const nameErr = errors.name?.message;
  const emailErr = errors.email?.message;
  const pwErr = errors.password?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && <Alert tone="danger">{formError}</Alert>}
      <Field label="Full name" htmlFor="name" error={nameErr}>
        <Input id="name" autoComplete="name" autoFocus {...fieldAria("name", nameErr)} {...register("name")} />
      </Field>
      <Field label="Email" htmlFor="email" error={emailErr}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" {...fieldAria("email", emailErr)} {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={pwErr}>
        <PasswordInput id="password" autoComplete="new-password" {...fieldAria("password", pwErr, "password-rules")} {...register("password")} />
      </Field>
      <PasswordChecklist id="password-rules" value={password} />
      <Button type="submit" size="lg" className="mt-1 w-full" loading={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
