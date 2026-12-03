"use client";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { verifyEmailAction } from "@/server/actions/auth";

type State = { status: "pending" } | { status: "success" } | { status: "error"; message: string };

/**
 * Consumes the single-use verification token once on mount. The ref guard prevents a
 * second call under React Strict Mode, which would otherwise fail with "already used".
 */
export function VerifyEmail({ token }: { token: string | undefined }) {
  const [state, setState] = React.useState<State>(() =>
    token ? { status: "pending" } : { status: "error", message: "This verification link is incomplete. Open the link from your email again." },
  );
  const started = React.useRef(false);

  React.useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    verifyEmailAction(token)
      .then((res) => setState(res.ok ? { status: "success" } : { status: "error", message: res.error.message }))
      .catch(() => setState({ status: "error", message: "Something went wrong. Please try again." }));
  }, [token]);

  if (state.status === "pending") {
    return (
      <div className="flex flex-col items-center py-4 text-center" role="status" aria-live="polite">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
        <p className="mt-4 text-sm text-muted-foreground">Verifying your email…</p>
      </div>
    );
  }

  if (state.status === "success") {
    return (
      <div className="flex flex-col items-center text-center" role="status" aria-live="polite">
        <span className="grid size-11 place-items-center rounded-full bg-success-soft">
          <CheckCircle2 className="size-5 text-success" aria-hidden />
        </span>
        <h2 className="mt-4 text-base font-semibold">Email verified</h2>
        <p className="mt-2 text-sm text-muted-foreground">Thanks for confirming. Your account is fully set up.</p>
        <Button asChild size="lg" className="mt-6 w-full">
          <Link href="/dashboard">Continue to dashboard</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center" role="alert">
      <span className="grid size-11 place-items-center rounded-full bg-danger-soft">
        <XCircle className="size-5 text-danger" aria-hidden />
      </span>
      <h2 className="mt-4 text-base font-semibold">We couldn&apos;t verify your email</h2>
      <p className="mt-2 text-sm text-muted-foreground">{state.message}</p>
      <p className="mt-2 text-sm text-muted-foreground">
        Signed in? You can request a new verification email from your dashboard.
      </p>
      <div className="mt-6 flex w-full flex-col gap-2">
        <Button asChild size="lg" className="w-full">
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
        <Button asChild variant="ghost" className="w-full">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    </div>
  );
}
