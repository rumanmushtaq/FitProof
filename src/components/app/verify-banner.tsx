"use client";
import { MailWarning } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/hooks/use-action";
import { resendVerificationAction } from "@/server/actions/auth";

export function VerifyBanner() {
  const { run, pending } = useAction(resendVerificationAction, {
    onSuccess: (d) =>
      d.alreadyVerified
        ? toast.success("Your email is already verified.")
        : toast.success(d.delivered ? "Verification email sent." : "Email isn't configured on this server; the verification link was written to the server log."),
  });
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-warning-soft px-4 py-2 text-[13px] sm:px-6">
      <MailWarning className="size-4 text-warning-ink" />
      <span className="flex-1">Please verify your email address to secure your account.</span>
      <Button size="sm" variant="secondary" loading={pending} onClick={() => run()}>Resend email</Button>
    </div>
  );
}
