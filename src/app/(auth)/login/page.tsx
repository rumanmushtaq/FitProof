import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { AuthCard, firstParam } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Only a *valid* session redirects; a stale cookie must still be able to sign in.
  if (await getCurrentUser()) redirect("/dashboard");
  const next = firstParam((await searchParams).next);
  return (
    <AuthCard
      title="Sign in to Fitproof"
      description="Welcome back. Pick up where you left off."
      footer={
        <>
          New to Fitproof?{" "}
          <Link href="/register" className="font-medium text-primary-soft-foreground underline-offset-4 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm next={next} />
    </AuthCard>
  );
}
