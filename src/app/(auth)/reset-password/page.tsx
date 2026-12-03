import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, firstParam } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const token = firstParam((await searchParams).token);

  if (!token) {
    return (
      <AuthCard title="Reset link missing" description="This page needs the link from your password reset email.">
        <Alert tone="warning">Open the link from your email again, or request a new one. Reset links expire after 1 hour.</Alert>
        <Button asChild size="lg" className="mt-6 w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      description="For your security, this signs you out on all devices."
      footer={
        <Link href="/login" className="font-medium text-primary-soft-foreground underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      }
    >
      <ResetPasswordForm token={token} />
    </AuthCard>
  );
}
