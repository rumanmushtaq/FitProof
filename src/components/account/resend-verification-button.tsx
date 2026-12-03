"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/hooks/use-action";
import { resendVerificationAction } from "@/server/actions/auth";

export function ResendVerificationButton() {
  const router = useRouter();
  const { run, pending } = useAction(resendVerificationAction, {
    onSuccess: (d) => {
      if (d.alreadyVerified) {
        toast.success("Your email is already verified.");
        router.refresh();
      } else {
        toast.success(d.delivered ? "Verification email sent. Check your inbox." : "Email isn't configured on this server; the verification link was written to the server log.");
      }
    },
  });
  return (
    <Button size="sm" variant="secondary" loading={pending} onClick={() => void run()}>
      Resend verification email
    </Button>
  );
}
