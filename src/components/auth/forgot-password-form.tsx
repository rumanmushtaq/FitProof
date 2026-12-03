"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { forgotSchema } from "@/lib/validation/auth";
import { forgotPasswordAction } from "@/server/actions/auth";
import { applyServerError, fieldAria } from "./form-utils";

type ForgotInput = z.infer<typeof forgotSchema>;

export function ForgotPasswordForm() {
  const [pending, startTransition] = React.useTransition();
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ForgotInput>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const res = await forgotPasswordAction(values);
      if (!res.ok) {
        // Rate limiting / validation are the only expected failures; never reveal whether an account exists.
        setFormError(applyServerError(res.error, setError, ["email"]));
        return;
      }
      setSentTo(values.email);
    });
  });

  if (sentTo) {
    return (
      <div className="flex flex-col items-center text-center" role="status">
        <span className="grid size-11 place-items-center rounded-full bg-success-soft">
          <MailCheck className="size-5 text-success" aria-hidden />
        </span>
        <h2 className="mt-4 text-base font-semibold">Check your email</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          If an account exists for <span className="font-medium text-foreground">{sentTo}</span>, we&apos;ve sent a link to reset your password. It
          expires in 1 hour.
        </p>
        <div className="mt-6 flex w-full flex-col gap-2">
          <Button asChild variant="secondary" className="w-full">
            <Link href="/login">Back to sign in</Link>
          </Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
        </div>
      </div>
    );
  }

  const emailErr = errors.email?.message;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && <Alert tone="danger">{formError}</Alert>}
      <Field label="Email" htmlFor="email" error={emailErr}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" autoFocus {...fieldAria("email", emailErr)} {...register("email")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
