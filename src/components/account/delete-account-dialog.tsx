"use client";
import { Trash2 } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAction } from "@/lib/hooks/use-action";
import { deleteAccountAction } from "@/server/actions/auth";

export function DeleteAccountDialog({ email }: { email: string }) {
  const [open, setOpen] = React.useState(false);
  const [password, setPassword] = React.useState("");
  const [confirmText, setConfirmText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const { run, pending } = useAction(deleteAccountAction, {
    onSuccess: (d) => {
      window.location.href = d.redirectTo;
    },
  });
  const confirmed = confirmText.trim().toUpperCase() === "DELETE";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (pending) return;
        setOpen(o);
        if (!o) {
          setPassword("");
          setConfirmText("");
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="danger"><Trash2 /> Delete account</Button>
      </DialogTrigger>
      <DialogContent title="Delete your account" description="This permanently deletes your account and everything in it. This can't be undone." size="sm">
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!password) {
              setError("Enter your password to confirm.");
              return;
            }
            if (!confirmed) return;
            const res = await run({ password });
            if (!res.ok) setError(res.error.fieldErrors?.password?.[0] ?? res.error.message);
          }}
        >
          <Alert tone="danger">
            Your profile, skills, experience, projects, saved jobs, analyses and resumes for <span className="font-medium">{email}</span> will be removed. Consider exporting your data first.
          </Alert>
          <Field label="Password" htmlFor="delete-password" error={error ?? undefined}>
            <Input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              value={password}
              aria-invalid={!!error}
              aria-describedby={error ? "delete-password-error" : undefined}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
            />
          </Field>
          <Field label={<>Type <span className="font-mono">DELETE</span> to confirm</>} htmlFor="delete-confirm">
            <Input id="delete-confirm" autoComplete="off" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
          </Field>
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" variant="danger" loading={pending} disabled={!confirmed || !password}>Permanently delete</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
