import { BadgeCheck, ChevronRight, Download, MailWarning, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { DeleteAccountDialog } from "@/components/account/delete-account-dialog";
import { ResendVerificationButton } from "@/components/account/resend-verification-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { aiStatus } from "@/server/ai/provider";
import { requireUserPage } from "@/server/auth/session";
import { emailConfigured } from "@/server/email";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUserPage();
  const ai = aiStatus();
  const aiReady = ai.tasks.filter((t) => t.ready || t.viaHelper).length;
  return (
    <div>
      <PageHeader title="Settings" description="Manage your account, security and data." />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Account</CardTitle>
              <CardDescription>
                Your sign-in details. Edit your public name and contact info in{" "}
                <Link href="/dashboard/profile" className="font-medium text-primary-soft-foreground hover:underline">Personal info</Link>.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
              <dt className="text-[13px] text-muted-foreground">Name</dt>
              <dd className="text-sm font-medium">{user.name}</dd>
              <dt className="text-[13px] text-muted-foreground">Email</dt>
              <dd className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <span className="break-all text-sm font-medium">{user.email}</span>
                {user.emailVerified ? (
                  <Badge tone="success"><BadgeCheck aria-hidden /> Verified</Badge>
                ) : (
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone="warning"><MailWarning aria-hidden /> Not verified</Badge>
                    {emailConfigured() ? <ResendVerificationButton /> : <span className="text-[13px] text-muted-foreground">Verification emails start once email sending (SMTP_URL) is set up.</span>}
                  </span>
                )}
              </dd>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Change password</CardTitle>
              <CardDescription>Changing your password signs out all other sessions.</CardDescription>
            </div>
          </CardHeader>
          <ChangePasswordForm />
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2"><Sparkles className="size-4" aria-hidden /> AI features</CardTitle>
              <CardDescription>See which tasks use an AI model and what runs on rules.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            {ai.error ? (
              <Badge tone="danger">Settings error</Badge>
            ) : aiReady ? (
              <Badge tone="success">AI on for {aiReady} of {ai.tasks.length} tasks</Badge>
            ) : (
              <Badge tone="neutral">Running without AI</Badge>
            )}
            <Button variant="secondary" asChild>
              <Link href="/dashboard/settings/ai">View AI status <ChevronRight /></Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Your data</CardTitle>
              <CardDescription>Download everything you&apos;ve stored in Fitproof — profile, jobs, analyses and resumes — as a JSON file.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Button variant="secondary" asChild>
              {/* plain anchor: a route handler download must not go through client-side navigation */}
              <a href="/api/account/export" download><Download /> Export my data</a>
            </Button>
          </CardContent>
        </Card>

        <Card className="border-danger/30">
          <CardHeader>
            <div>
              <CardTitle className="text-danger">Danger zone</CardTitle>
              <CardDescription>Permanently delete your account and all associated data. You&apos;ll be asked for your password.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <DeleteAccountDialog email={user.email} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
