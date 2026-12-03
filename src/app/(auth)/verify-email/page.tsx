import type { Metadata } from "next";
import { AuthCard, firstParam } from "@/components/auth/auth-card";
import { VerifyEmail } from "@/components/auth/verify-email";

export const metadata: Metadata = { title: "Verify your email", robots: { index: false } };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const token = firstParam((await searchParams).token);
  return (
    <AuthCard title="Email verification">
      {/* key: re-run verification if the token in the URL changes */}
      <VerifyEmail key={token ?? "none"} token={token} />
    </AuthCard>
  );
}
